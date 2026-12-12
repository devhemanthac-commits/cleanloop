const DAY=86_400_000;
const ID=/^hs-(?:none|[0-9a-f]{2,256})--?\d{1,5}--?\d{1,5}$/;
const conditions=new Set(['bin_missing','bin_overflowing','collection_gap_reported','mixed_waste_observed','inspection_clear','inspection_waste','other_uncertain']);
const markers=new Map([
 ['bin_missing','A disposal-access gap is possible. Confirm whether a maintained bin or alternative service exists.'],
 ['bin_overflowing','Existing capacity or servicing may not match demand. Check bin capacity and emptying schedules.'],
 ['collection_gap_reported','A collection gap was reported. Confirm dates and coverage with the responsible service.'],
 ['mixed_waste_observed','Mixed material was observed. Review signage and available segregation options.']
]);
const categories=new Set(['plastic','metal','cans','mixed','mixed waste','paper','glass','organic','other']);
const db=(e,q,...a)=>e.DB.prepare(q).bind(...a);
const first=(e,q,...a)=>db(e,q,...a).first();
const all=async(e,q,...a)=>(await db(e,q,...a).all()).results;
const response=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const error=(message,s)=>response({error:message},s);
const day=t=>t.slice(0,10);
const stamp=v=>new Date(v).toISOString();

const siteScope=`(?='admin' OR campus=?)`;
const incidentSelect=`
 WITH authorized AS (SELECT * FROM hotspot_sites WHERE ${siteScope}),
 info AS (
  SELECT i.site_id,COUNT(DISTINCT substr(i.observed_at,1,10)) AS observed_days,MAX(i.observed_at) AS last_observed,
    MAX(i.complete_at) AS last_complete
  FROM hotspot_incidents i JOIN authorized s ON s.id=i.site_id GROUP BY i.site_id
 ), daily AS (
  SELECT i.site_id,COUNT(DISTINCT substr(i.observed_at,1,10)) AS recurring_days,
   MAX(CASE WHEN r.status IN ('verified','assigned','evidence_submitted') THEN 1 ELSE 0 END) AS recurring_active
  FROM hotspot_incidents i JOIN info a ON i.site_id=a.site_id JOIN reports r ON r.id=i.report_id
  WHERE EXISTS (SELECT 1 FROM hotspot_incidents p WHERE p.site_id=i.site_id AND p.report_id<>i.report_id
   AND p.complete_at<i.observed_at AND substr(p.complete_at,1,10)<substr(i.observed_at,1,10))
  GROUP BY i.site_id
 ), renewed AS (
  SELECT i.site_id,MAX(CASE WHEN p.status IN ('verified','assigned','evidence_submitted') THEN 1 ELSE 0 END) AS active
  FROM hotspot_incidents i JOIN reports p ON p.id=i.report_id JOIN info a ON a.site_id=i.site_id
  WHERE i.observed_at>a.last_complete AND substr(i.observed_at,1,10)>substr(a.last_complete,1,10)
  GROUP BY i.site_id
 )
 SELECT s.id,s.lat,s.lon,s.campus,(SELECT name FROM auth_colleges WHERE id=s.campus) AS unit_name,s.first_seen,i.observed_days,i.last_observed,i.last_complete,
  COALESCE(d.recurring_days,0) AS recurrences,
  CASE WHEN i.observed_days IS NULL THEN 'unobserved'
       WHEN i.last_complete IS NULL THEN 'active'
       WHEN COALESCE(n.active,0)=1 THEN 'reopened'
       ELSE 'completed' END AS profile_status
 FROM authorized s LEFT JOIN info i ON i.site_id=s.id LEFT JOIN daily d ON d.site_id=s.id
 LEFT JOIN renewed n ON n.site_id=s.id`;
const summary=r=>({
 id:r.id,lat:r.lat,lon:r.lon,status:r.profile_status,responsibleUnit:r.unit_name??null,observedDays:r.observed_days??0,
 recurrences:r.recurrences,lastObservedAt:r.last_observed??null
});
function pattern(s){
 if(!s.observedDays) return 'no evidence';
 if(s.recurrences) return 'verified recurrence after cleanup';
 if(s.observedDays>=2) return 'observed on separate days';
 return 'single verified observation day';
}
function classify(value){
 if(typeof value!=='string')return null;
 const label=value.startsWith('Llama pre-check: ')?value.split(' · ').slice(1).join(' · '):value;
 return categories.has(label)?({cans:'metal','mixed waste':'mixed'}[label]||label):null;
}
function fieldView(x){return {id:x.id,condition:x.condition,note:x.note,at:x.at};}
async function details(e,row){
 const [evidence,field]=await Promise.all([
   all(e,`SELECT MAX(r.screening) AS screening,substr(i.observed_at,1,10) AS observed_day
     FROM hotspot_incidents i JOIN reports r ON r.id=i.report_id WHERE i.site_id=?
     GROUP BY 2,r.screening ORDER BY 2 DESC LIMIT 500`,row.id),
   all(e,"SELECT id,condition,note,at FROM hotspot_observations WHERE site_id=? ORDER BY at DESC,id DESC LIMIT 100",row.id)
 ]);
 const byCategory=new Map(), signal=new Map();
 for(const r of evidence){
  const category=classify(r.screening);
  if(category){const days=byCategory.get(category)??new Set(); days.add(r.observed_day); byCategory.set(category,days);}
 }
 for(const r of field){
  if(markers.has(r.condition)){const days=signal.get(r.condition)??new Set();days.add(day(r.at));signal.set(r.condition,days);}
 }
 const s=summary(row);
 const bin=await first(e,`SELECT MIN((b.lat-?)*(b.lat-?)+(b.lon-?)*(b.lon-?)*?) AS squared
   FROM bins b WHERE b.lat BETWEEN ? AND ? AND b.lon BETWEEN ? AND ?`,
   row.lat,row.lat,row.lon,row.lon,Math.cos(row.lat*Math.PI/180)**2,row.lat-.2,row.lat+.2,row.lon-.2,row.lon+.2);
 const nearestBinMetres=bin?.squared==null?null:Math.round(Math.sqrt(bin.squared)*111200/25)*25;
 return {...s,nearestBinMetres,pattern:pattern(s),
  categories:[...byCategory].map(([category,days])=>({category,observedDays:days.size})).sort((a,b)=>b.observedDays-a.observedDays||a.category.localeCompare(b.category)),
  suspectedCauses:[...signal].map(([condition,days])=>({condition,observedDays:days.size,interpretation:markers.get(condition)})).sort((a,b)=>b.observedDays-a.observedDays||a.condition.localeCompare(b.condition)),
  evaluation:await evaluation(e,row),observations:field.slice(0,30).map(fieldView)};
}
async function evaluation(e,row){
 if(!row.last_complete) return {state:'no-completed-cleanup',anchor:null,before:null,after:null};
 const anchorMs=Date.parse(row.last_complete);
 if(!Number.isFinite(anchorMs)) return {state:'insufficient-evidence',anchor:null,before:null,after:null};
 // Exclude the day work completed, where observations cannot cleanly be assigned to either window.
 const midnight=Date.parse(stamp(anchorMs).slice(0,10)+'T00:00:00.000Z');
 const windows=[[stamp(midnight-28*DAY),stamp(midnight)],[stamp(midnight+DAY),stamp(midnight+29*DAY)]];
 const quantify=async ([from,to])=>{
  const [reports,inspections]=await Promise.all([
   first(e,`SELECT COUNT(DISTINCT substr(observed_at,1,10)) AS n FROM hotspot_incidents
    WHERE site_id=? AND observed_at>=? AND observed_at<?`,row.id,from,to),
   first(e,`SELECT COUNT(DISTINCT substr(at,1,10)) AS n,
      COUNT(DISTINCT CASE WHEN condition='inspection_waste' THEN substr(at,1,10) END) AS litter
    FROM hotspot_observations WHERE site_id=? AND at>=? AND at<? AND condition IN ('inspection_clear','inspection_waste')`,row.id,from,to)
  ]);
  return {from,to,verifiedSiteDays:reports.n,inspectionDays:inspections.n,inspectionDaysWithWaste:inspections.litter};
 };
 const [before,after]=await Promise.all(windows.map(quantify));
 const enough=before.inspectionDays>=4&&after.inspectionDays>=4&&Math.abs(before.inspectionDays-after.inspectionDays)<=1;
 const state=Date.now()<Date.parse(after.to)?'collecting-follow-up':enough?'descriptive-comparison':'insufficient-evidence';
 return {state,anchor:row.last_complete,before,after,note:state==='descriptive-comparison'?'Counts describe observed site days only; they do not establish cause or intervention impact.':'Comparable coverage requires at least four documented inspection days in each four-week window, with coverage differing by at most one day.'};
}

async function requestJson(r){
 if(r.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return null;
 const limit=2048, stream=r.body?.getReader(), bytes=new Uint8Array(limit);
 if(!stream)return null;
 let n=0;
 for(;;){
  const {value,done}=await stream.read();
  if(done)break;
  if(n+value.length>limit){await stream.cancel();return null;}
  bytes.set(value,n);n+=value.length;
 }
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));}catch{return null;}
}
export async function hotspotRoute(r,e,path,u){
 if(path!=='/api/hotspots'&&!path.startsWith('/api/hotspots/'))return null;
 if(!u)return error('Sign in first.',401);
 if(!['admin','faculty'].includes(u.role)||u.role==='faculty'&&!u.campus)return error('Coordinator access required.',403);
 const isIndex=path==='/api/hotspots';
 if(r.method!=='GET'&&(r.method!=='POST'||isIndex))return error('Method not allowed.',405);
 const scope=[u.role,u.campus??null];
 try {
  if(isIndex){
   const rows=await all(e,incidentSelect+" WHERE i.observed_days IS NOT NULL ORDER BY i.last_observed DESC,s.id LIMIT 100",...scope);
   return response({hotspots:rows.map(summary)});
  }
  const id=path.slice('/api/hotspots/'.length);
  if(!ID.test(id))return error('Hotspot not found.',404);
  const row=await first(e,incidentSelect+" WHERE s.id=?",...scope,id);
  if(!row)return error('Hotspot not found.',404);
  if(r.method==='GET')return response({hotspot:await details(e,row)});
  const origin=new URL(r.url).origin;
  if(r.headers.get('Origin')!==origin||![null,'same-origin','none'].includes(r.headers.get('Sec-Fetch-Site')))return error('Request origin refused.',403);
  const d=await requestJson(r);
  if(!d||!conditions.has(d.condition)||typeof (d.note??'')!=='string'||(d.note??'').length>240||/[\u0000-\u001f\u007f]/u.test(d.note??''))
    return error('Choose a supported field observation and use at most 240 characters.',400);
  const at=stamp(Date.now()), note=(d.note??'').trim();
  const recent=await first(e,`SELECT COUNT(*) AS n FROM hotspot_observations WHERE site_id=? AND actor=? AND substr(at,1,10)=?`,id,u.id,day(at));
  if(recent.n>=10)return error('Daily field observation limit reached for this site.',429);
  const out=await first(e,`INSERT INTO hotspot_observations(id,site_id,actor,condition,note,at)
   SELECT ?,id,?,?,?,? FROM hotspot_sites WHERE id=? AND ${siteScope}
   RETURNING id,condition,note,at`,crypto.randomUUID(),u.id,d.condition,note,at,id,...scope);
  if(!out)return error('Hotspot not found.',404);
  return response({observation:fieldView(out)},201);
 }catch{return error('Could not load hotspot intelligence.',503);}
}
