/** Staff-only planning, not authorization to place or publish a bin. */
const DAY=86_400_000;
const BASELINE=28,WINDOW=14,GRID=.005,RADIUS=600,MIN_DAYS=2,MAX_CANDIDATES=6;
const MAX_REPORTS=2500, MAX_BINS=100;
const STATES=['verified','assigned','evidence_submitted','completed','closed'];
const round=(n,d=0)=>Number(n.toFixed(d));
const iso=d=>new Date(d).toISOString();
const day=d=>iso(d).slice(0,10);
const midnight=t=>Math.floor(t/DAY)*DAY;
const radians=n=>n*Math.PI/180;
const distance=(a,b)=>{
 const dlat=radians(a.lat-b.lat),dlon=radians(a.lon-b.lon);
 const h=Math.sin(dlat/2)**2+Math.cos(radians(a.lat))*Math.cos(radians(b.lat))*Math.sin(dlon/2)**2;
 return 12_742_000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
};
const grid=x=>Math.floor(x/GRID);
const inside=(r,b)=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&r.lat>=b[0]&&r.lon>=b[1]&&r.lat<=b[2]&&r.lon<=b[3];
const site=r=>[grid(r.lat),grid(r.lon)];
const center=([i,j])=>({lat:round((i+.5)*GRID,4),lon:round((j+.5)*GRID,4)});
const validTime=s=>Number.isFinite(Date.parse(s));
const nearest=(site,bins)=>bins.reduce((best,bin)=>Math.min(best,distance(site,bin)),Infinity);
const keyFor=r=>site(r).join(',');
const siteDays=rows=>new Set(rows.map(r=>keyFor(r)+'|'+r.created.slice(0,10))).size;

export function buildPlanning({reports,bins,bounds,campus,area=null,simulation=null},clock=Date.now()) {
 const end=midnight(clock), baselineStart=end-BASELINE*DAY;
 const radius=simulation?.radiusM??RADIUS;
 const cap=simulation?Math.min(MAX_CANDIDATES,Math.floor(simulation.budget/simulation.unitCost)):MAX_CANDIDATES;
 const method={baselineDays:BASELINE,impactDays:WINDOW,gridDegrees:GRID,servedRadiusM:radius,minSiteDays:MIN_DAYS,maxCandidates:MAX_CANDIDATES,
 scoreRule:'Prioritize uncovered site-days; penalize proximity to an installed bin and discount areas already represented by a higher-ranked candidate.'};
 const notes=[
 'Heuristic planning only. A coarse center is not an installation site, access route or permission.',
 'Require staff approval, a public-site/access check, and a named collection and maintenance owner before placement. Nothing is inserted or published by this estimate.',
 'Coverage means straight-line distance to a grid center, not walking access; roads, barriers and collection capacity are not modeled.',
 'Counts use verified non-duplicate grid-cell dates (UTC). Zero means no verified observations found, not zero waste.',
 'Before/after counts use the bin register date as a proxy for placement. Equal windows exclude that date; changes are descriptive, not causal, and can reflect reporting or seasonal changes.'
 ];
 const inScope=r=>inside(r,bounds)&&(!area||distance(area,r)<=area.radius_km*1000);
 const verified=reports.filter(r=>inScope(r)&&STATES.includes(r.status)&&r.verified_at&&validTime(r.created)&&validTime(r.verified_at)&&Date.parse(r.verified_at)<=clock);
 const installed=bins.filter(b=>inScope(b)&&validTime(b.created)&&Date.parse(b.created)<=clock);
 const sites=new Map();
 for(const r of verified){
  const timestamp=Date.parse(r.created);
  if(timestamp<baselineStart||timestamp>=end)continue;
  const key=keyFor(r);
  const item=sites.get(key)||{key,...center(site(r)),days:new Set()};
  item.days.add(r.created.slice(0,10));sites.set(key,item);
 }
 const eligible=[...sites.values()].filter(s=>s.days.size>=MIN_DAYS&&inScope(s))
 .map(s=>({...s,covered:nearest(s,installed)<=radius}));
 const gaps={eligibleSiteDays:0,coveredSiteDays:0,uncoveredSiteDays:0};
 for(const s of eligible){gaps.eligibleSiteDays+=s.days.size;gaps[s.covered?'coveredSiteDays':'uncoveredSiteDays']+=s.days.size;}
 const candidates=[],selected=new Set(),offered=new Set();
 for(let step=0;step<cap;step++){
  let best=null;
  for(const place of eligible){
   if(place.covered||offered.has(place.key))continue;
   const near=nearest(place,installed);
   const influence=eligible.filter(other=>distance(place,other)<=radius);
   const candidateCoverage=influence.filter(other=>!other.covered&&!selected.has(other.key));
   const gain=candidateCoverage.reduce((n,s)=>n+s.days.size,0);
   if(!gain)continue;
   const score=gain*(.6+.4*Math.min(1,near/(radius*2)));
   const info={place,near,gain,score,candidateCoverage,covered:influence.filter(other=>other.covered).reduce((n,s)=>n+s.days.size,0)};
   if(!best||score>best.score||(score===best.score&&place.key<best.place.key))best=info;
  }
  if(!best)break;
  offered.add(best.place.key);
  for(const s of best.candidateCoverage)selected.add(s.key);
  candidates.push({lat:best.place.lat,lon:best.place.lon,rank:step+1,score:round(best.score,2),siteDays:best.place.days.size,coveredSiteDays:best.covered,newlyCoveredSiteDays:best.gain,nearestBinM:Number.isFinite(best.near)?round(best.near/25)*25:null});
 }
 const comparisons=installed.map(b=>{
  const registered=midnight(Date.parse(b.created));
  const beforeStart=registered-WINDOW*DAY,beforeEnd=registered,afterStart=registered+DAY,afterEnd=afterStart+WINDOW*DAY;
  const record={binId:b.id,binName:b.name,recordedAt:b.created,state:'awaiting_after_window',
   beforeStart:day(beforeStart),beforeEnd:day(beforeEnd),afterStart:day(afterStart),afterEnd:day(afterEnd),
   beforeSiteDays:null,afterSiteDays:null,changeSiteDays:null};
  if(afterEnd>end)return record;
  const near=verified.filter(r=>distance(center(site(r)),b)<=RADIUS);
  const count=(start,stop)=>siteDays(near.filter(r=>Date.parse(r.created)>=start&&Date.parse(r.created)<stop));
  if(!near.some(r=>Date.parse(r.created)>=beforeStart&&Date.parse(r.created)<afterEnd))return {...record,state:'no_observations'};
  const before=count(beforeStart,beforeEnd),after=count(afterStart,afterEnd);
  if(!before&&!after)return {...record,state:'no_observations'};
  return {...record,state:'descriptive',beforeSiteDays:before,afterSiteDays:after,changeSiteDays:after-before};
 });
 const newCoverage=candidates.reduce((n,c)=>n+c.newlyCoveredSiteDays,0);
 const scenario=simulation?{...simulation,recommendedBins:candidates.length,estimatedCost:candidates.length*simulation.unitCost,
  beforeCoveredSiteDays:gaps.coveredSiteDays,newlyCoveredSiteDays:newCoverage,eligibleSiteDays:gaps.eligibleSiteDays,
  coveragePercent:gaps.eligibleSiteDays?round(100*(gaps.coveredSiteDays+newCoverage)/gaps.eligibleSiteDays,1):null,
  candidateLimit:cap,
  demand:eligible.slice().sort((a,b)=>b.days.size-a.days.size||a.key.localeCompare(b.key)).slice(0,100)
    .map(x=>({lat:x.lat,lon:x.lon,siteDays:x.days.size,status:x.covered?'existing':selected.has(x.key)?'proposed':'uncovered'}))}:null;
 return {simulation:scenario,scope:campus,generatedAt:iso(clock),method:{...method,baselineStart:day(baselineStart),baselineEnd:day(end),windowEndsExclusive:true},candidates,gaps,comparisons,notes};
}
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const all=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
export async function planningRoute(request,env,path,user) {
 if(path!=='/api/planning')return null;
 if(request.method!=='GET')return response({error:'Method not allowed.'},405);
 if(!user||!['faculty','admin'].includes(user.role))return response({error:'Staff planning access required.'},user?403:401);
 try{
  const params=new URL(request.url).searchParams;
  const requested=params.get('campus');
  const fields=['budget','unitCost','radiusM'];
  let simulation=null;
  if(fields.some(k=>params.has(k))){
   if(fields.some(k=>!/^\d{1,8}$/.test(params.get(k)||'')))return response({error:'Enter a whole-rupee budget and cost, and a coverage radius.'},400);
   const [budget,unitCost,radiusM]=fields.map(k=>Number(params.get(k)));
   if(budget<0||budget>1_000_000||unitCost<100||unitCost>100_000||radiusM<50||radiusM>1500)
    return response({error:'Use budget ₹0–10,00,000, cost ₹100–1,00,000 and radius 50–1500 metres.'},400);
   simulation={budget,unitCost,radiusM};
  }
  const areas=await all(env.DB,'SELECT campus,lat,lon,radius_km,active FROM nss_service_areas ORDER BY campus');
  const campus=user.role==='faculty'?user.campus:(requested||env.PILOT_CAMPUS||areas.find(x=>x.active===1)?.campus);
  if(!campus||(user.role==='faculty'&&requested&&requested!==campus))
   return response({error:'Planning is outside this review scope.'},403);
  let area=null,bounds;
  if(areas.length){
   area=areas.find(x=>x.active===1&&x.campus===campus);
   if(!area)return response({error:'Configure an active service area for this college first.'},403);
   const y=area.radius_km/110,x=y/Math.max(.01,Math.cos(radians(Math.abs(area.lat)+y)));
   bounds=[area.lat-y,area.lon-x,area.lat+y,area.lon+x];
  }else{
   if(campus!==env.PILOT_CAMPUS)return response({error:'Planning is outside this pilot scope.'},403);
   const raw=String(env.PILOT_BOUNDS||'').split(',');
   bounds=raw.length===4&&raw.every(x=>x.trim())?raw.map(Number):[];
  }
  if(bounds.length!==4||bounds.some(n=>!Number.isFinite(n))||bounds[0]>=bounds[2]||bounds[1]>=bounds[3]||bounds[0]<-90||bounds[2]>90||bounds[1]<-180||bounds[3]>180)
   return response({error:'Configure a supported, approved planning boundary.'},503);
  const clock=Date.now();
  const bins=await all(env.DB,'SELECT id,name,lat,lon,created FROM bins WHERE lat>=? AND lon>=? AND lat<=? AND lon<=? ORDER BY created DESC LIMIT ?',...bounds,MAX_BINS+1);
  if(bins.length>MAX_BINS)return response({error:'Planning bin scope exceeds the current pilot limit.'},503);
  const afterCutoff=midnight(clock)-(WINDOW+1)*DAY;
  const installTimes=bins.filter(b=>validTime(b.created)&&Date.parse(b.created)<=afterCutoff).map(b=>midnight(Date.parse(b.created))-WINDOW*DAY);
  const oldest=Math.min(midnight(clock)-BASELINE*DAY,...installTimes);
  const reports=await all(env.DB,`SELECT lat,lon,status,created,verified_at FROM reports
    WHERE campus=? AND lat>=? AND lon>=? AND lat<=? AND lon<=? AND created>=? AND created<?
      AND verified_at IS NOT NULL AND status IN ('verified','assigned','evidence_submitted','completed','closed')
    ORDER BY created DESC LIMIT ?`,campus,...bounds,iso(oldest),iso(midnight(clock)),MAX_REPORTS+1);
  if(reports.length>MAX_REPORTS)return response({error:'Planning observation scope exceeds the current pilot limit.'},503);
  return response(buildPlanning({reports,bins,bounds,campus,area,simulation},clock));
 }catch{return response({error:'Planning data is temporarily unavailable.'},503);}
}
