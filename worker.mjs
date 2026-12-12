import {assetsManagementRoute} from './assets-management.mjs';
import {hotspotRoute} from './hotspots.mjs';
import {documentationRoute} from './documentation.mjs';
import {preflightRoute,cachedPreflight} from './preflight.mjs';
import {authRoute,getUser,findStudent,listStudents} from './auth.mjs';

import {planningRoute} from './planning.mjs';
import {interventionRoute} from './interventions.mjs';
import {nssRoute,resolveCampusMatch} from './nss-matching.mjs';
import {publishAdminCell,readHeatmap,refreshHeatmap} from './heatmap.mjs';

const MAX_BYTES=1_500_000;
const ID=/^[a-f0-9-]{36}$/i;
const LIVE=new Set(['verified','assigned','evidence_submitted']);
const STAFF=new Set(['admin','faculty']);
const DAY=86_400_000;
const now=()=>new Date().toISOString();
const status=(code,message)=>{throw Object.assign(new Error(message),{status:code});};
const j=(data,code=200,cache='private, no-store')=>Response.json(data,{status:code,headers:{
 'Cache-Control':cache,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'
}});
const statement=(e,sql,...args)=>e.DB.prepare(sql).bind(...args);
const one=(e,sql,...args)=>statement(e,sql,...args).first();
const many=async(e,sql,...args)=>(await statement(e,sql,...args).all()).results;
const run=(e,sql,...args)=>statement(e,sql,...args).run();
const knownId=s=>typeof s==='string'&&ID.test(s);
const clean=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/u.test(s)?s.trim():status(400,'Check the text length and try again.');
const safeReq=(r,url)=>{
 if(r.method==='POST'&&r.headers.get('Origin')!==url.origin)status(403,'This action must start inside CleanLoop.');
};
async function bytes(r,max){
 const length=r.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))status(413,'This file is too large.');
 const rd=r.body?.getReader();
 if(!rd)status(400,'The request body is missing.');
 const parts=[]; let count=0;
 for(;;){const {done,value}=await rd.read();if(done)break;count+=value.byteLength;
  if(count>max){await rd.cancel();status(413,'This file is too large.');}
  parts.push(value);
 }
 const result=new Uint8Array(count);let offset=0;
 for(const p of parts){result.set(p,offset);offset+=p.length;}
 return result;
}
async function body(r){
 if(r.headers.get('Content-Type')?.split(';')[0]!=='application/json')status(415,'Send JSON.');
 let v;
 try{v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bytes(r,8192)));}
 catch(e){if(e.status)throw e;status(400,'Invalid JSON.');}
 if(!v||typeof v!=='object'||Array.isArray(v))status(400,'Invalid JSON.');
 return v;
}
function latlon(lat,lon){
 if((typeof lat!=='number'&&!(typeof lat==='string'&&lat.trim()))||(typeof lon!=='number'&&!(typeof lon==='string'&&lon.trim())))status(400,'Confirm a map pin first.');
 const a=Number(lat),b=Number(lon);
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180)status(400,'Confirm a valid map pin.');
 return [a,b];
}
function jpeg(data){
 if(data.length<20||data[0]!==255||data[1]!==216||data.at(-2)!==255||data.at(-1)!==217)return false;
 let i=2,dimensions=false;
 while(i<data.length-4){
  if(data[i++]!==255)return false;
  while(data[i]===255)i++;
  const m=data[i++];
  if(m===0xda)return dimensions&&i+2<data.length-2;
  if(m===0||m===216||m===217||m===0xfe||m===0xe1||m===0xed)return false;
  const len=data[i]*256+data[i+1];
  if(!Number.isSafeInteger(len)||len<2||i+len>data.length-2)return false;
  if(m===0xc0||m===0xc1||m===0xc2){
    if(len<8)return false;
    const h=data[i+3]*256+data[i+4],w=data[i+5]*256+data[i+6];
    if(!h||!w||w>2400||h>2400)return false;
    dimensions=true;
  }
  i+=len;
 }
 return false;
}
async function photo(r){
 if(r.headers.get('content-type')?.split(';')[0]!=='image/jpeg')status(415,'Use a JPEG photo.');
 const data=await bytes(r,MAX_BYTES);
 if(!jpeg(data))status(422,'The photo is invalid or contains metadata. Reopen it in CleanLoop and try again.');
 return data;
}
function campusFor(e,lat,lon){
 const campus=e.PILOT_CAMPUS;
 const bounds=(e.PILOT_BOUNDS||'').split(',').map(Number);
 if(!campus||bounds.length!==4||!bounds.every(Number.isFinite))return null;
 return lat>=bounds[0]&&lat<=bounds[2]&&lon>=bounds[1]&&lon<=bounds[3]?campus:null;
}
const publicReport=(r)=>({id:r.id,note:r.note,status:r.status==='duplicate'?(r.canonical_status||'duplicate'):r.status,duplicate:r.status==='duplicate',created:r.created,completed:r.canonical_completed??r.completed,screening:r.screening});
const reviewReport=r=>({...publicReport(r),status:r.status,lat:r.lat,lon:r.lon,assignee:r.assignee,followupAt:r.followup_at,hasAfter:!!r.after_key});
const scope=(u,r)=>u.role==='admin'||(u.role==='faculty'&&!!u.campus&&r.campus===u.campus);
const userRequired=u=>{if(!u)status(401,'Sign in first.');};
const staffRequired=u=>{userRequired(u);if(!STAFF.has(u.role))status(403,'Coordinator access required.');};
async function reportUpload(r,e,u,ctx,instant=false){
 userRequired(u);
 let reason=null;
 if(instant){
  if(u.role!=='admin')status(403,'Administrator access required.');
  if(r.headers.get('X-Admin-Confirmed')!=='1')status(400,'Confirm that you personally observed this site.');
  try{reason=clean(decodeURIComponent(r.headers.get('X-Admin-Reason')||''),240);}
  catch(err){if(err.status)throw err;status(400,'The reason could not be read.');}
  if(reason.length<5)status(400,'Enter a short reason for publishing this observation.');
 }
 const nonce=r.headers.get('X-Report-Key');
 if(!knownId(nonce))status(400,'Start the report again to get a submission reference.');
 const [lat,lon]=latlon(r.headers.get('X-Latitude'),r.headers.get('X-Longitude'));
 let note;
 try{note=clean(decodeURIComponent(r.headers.get('X-Report-Note')||''),300);}
 catch(err){if(err.status)throw err;status(400,'The note could not be read.');}
 const existing=async old=>{
  // A nonce from an ordinary submission never changes that submission to verified.
  if(instant && !await one(e,"SELECT id FROM activity_log WHERE report_id=? AND action='admin-publish' AND actor=? LIMIT 1",old.id,u.id))
    status(409,'This submission was already queued. Start a new confirmed observation or review it normally.');
  return j({report:publicReport(old)});
 };
 const old=await one(e,'SELECT * FROM reports WHERE owner=? AND nonce=?',u.id,nonce);
 if(old)return await existing(old);
 const today=new Date().toISOString().slice(0,10);
 const count=await one(e,'SELECT COUNT(*) AS n FROM reports WHERE owner=? AND created>=?',u.id,today);
 if(count.n>=8)status(429,'Daily report limit reached.');
 if(r.headers.get('X-Evidence-Consent')!=='1')status(400,'Confirm private evidence storage before sending.');
 const data=await photo(r);
 const precheck=instant?null:await cachedPreflight(e,u,data).catch(()=>null);
 if(precheck?.status==='unrelated'&&r.headers.get('X-Preflight-Override')!=='1')
  status(422,'Cloudflare flagged this photo as unrelated. Replace it or explicitly request human review.');
 const initialScreen=instant?'admin confirmed':precheck?('Llama pre-check: '+precheck.status+(precheck.category==='unknown'?'':' · '+precheck.category)):'pending';
 let adopted=null;
 try{adopted=await one(e,`SELECT campus,center_lat AS lat,center_lon AS lon,radius_m FROM adopted_zones
  WHERE status='adopted' AND south<=? AND north>=? AND west<=? AND east>=? ORDER BY id LIMIT 1`,
  lat,lat,lon,lon);}catch{}
 const insideAdopted=adopted&&meters({lat,lon},adopted)<=adopted.radius_m;
 const matched=insideAdopted?{configured:true,campus:adopted.campus}:await resolveCampusMatch(e,lat,lon);
 const id=crypto.randomUUID(),key=id+'/initial.jpg',at=now(),campus=matched.configured?matched.campus:campusFor(e,lat,lon);
 await e.PHOTOS.put(key,data,{httpMetadata:{contentType:'image/jpeg'}});
 let inserted;
 try{
  const insert=statement(e,`INSERT INTO reports(id,owner,nonce,campus,lat,lon,note,photo_key,status,screening,created,updated,verified_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?
   WHERE (SELECT COUNT(*) FROM reports WHERE owner=? AND created>=?)<8
   ON CONFLICT(owner,nonce) DO NOTHING RETURNING *`,
   id,u.id,nonce,campus,lat,lon,note,key,instant?'verified':'queued',initialScreen,
   at,at,instant?at:null,u.id,today);
  if(instant){
   const results=await e.DB.batch([
    insert,
    statement(e,`INSERT INTO activity_log(id,report_id,actor,action,note,at)
      SELECT ?,id,owner,'admin-publish',?,? FROM reports WHERE id=?`,crypto.randomUUID(),reason,at,id),
    publishAdminCell(e,id,at)
   ]);
   inserted=results[0].results?.[0];
  }else inserted=await insert.first();
 }
 catch(er){await e.PHOTOS.delete(key).catch(()=>{});throw er;}
 if(!inserted){
  await e.PHOTOS.delete(key).catch(()=>{});
  const duplicate=await one(e,'SELECT * FROM reports WHERE owner=? AND nonce=?',u.id,nonce);
  if(duplicate)return await existing(duplicate);
  status(429,'Daily report limit reached.');
 }
 if(!instant&&!precheck&&e.REPORT_QUEUE)ctx.waitUntil(Promise.resolve().then(()=>e.REPORT_QUEUE.send({id})).catch(()=>{}));
 return j({report:publicReport(inserted)},201);
}
async function evidence(r,e,u,id,url){
 staffRequired(u);
 if(!knownId(id))status(404,'Photo not found.');
 const report=await one(e,'SELECT * FROM reports WHERE id=?',id);
 if(!report||!scope(u,report))status(404,'Photo not found.');
 const key=url.searchParams.get('kind')==='after'?report.after_key:report.photo_key;
 const f=key?await e.PHOTOS.get(key):null;
 if(!f)status(404,'Photo not found.');
 return new Response(f.body,{headers:{'Content-Type':'image/jpeg','Content-Disposition':'inline','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}
async function cleanup(r,e,u,id){
 userRequired(u);
 if(u.role!=='student'||!knownId(id))status(403,'Student assignment required.');
 const row=await one(e,'SELECT id FROM reports WHERE id=? AND assignee=? AND campus=? AND status=?',id,u.id,u.campus,'assigned');
 if(!row)status(404,'Assigned work not found.');
 const data=await photo(r),key=id+'/after-'+crypto.randomUUID()+'.jpg';
 await e.PHOTOS.put(key,data,{httpMetadata:{contentType:'image/jpeg'}});
 let updated;
 try{updated=await one(e,"UPDATE reports SET after_key=?,status='evidence_submitted',updated=? WHERE id=? AND assignee=? AND campus=? AND status='assigned' RETURNING *",key,now(),id,u.id,u.campus);}
 catch(er){await e.PHOTOS.delete(key).catch(()=>{});throw er;}
 if(!updated){await e.PHOTOS.delete(key).catch(()=>{});status(409,'This assignment changed. Reload your work list.');}
 return j({report:reviewReport(updated)});
}
const meters=(x,y)=>{
 const q=Math.PI/180,a=(y.lat-x.lat)*q,b=(y.lon-x.lon)*q;
 const s=Math.sin(a/2)**2+Math.cos(x.lat*q)*Math.cos(y.lat*q)*Math.sin(b/2)**2;
 return 12742000*Math.asin(Math.min(1,Math.sqrt(s)));
};
async function review(r,e,u){
 staffRequired(u);
 const d=await body(r),reason=clean(d.reason??'',240);
 if(!knownId(d.id)||!reason)status(400,'Choose a report and enter a short reason.');
 const row=await one(e,'SELECT * FROM reports WHERE id=?',d.id);
 if(!row||!scope(u,row))status(404,'Report not found.');
 const at=now();let update,statusNext,args=[];
 switch(d.action){
 case 'verify':
  if(row.status!=='queued')break;
  statusNext='verified';update=',verified_at=?';args=[at];break;
 case 'reject':
  if(row.status!=='queued')break;
  statusNext='rejected';break;
 case 'assign': {
  if(!['verified','assigned'].includes(row.status)||!row.campus)break;
  const student=await findStudent(e,row.campus,clean(d.assignee??'',254));
  if(!student)status(400,'Choose an enrolled NSS student from this college.');
  statusNext='assigned';update=',assignee=?';args=[student.id];break;
 }
 case 'merge': {
  if(row.status!=='queued'||!knownId(d.targetId)||d.targetId===row.id)break;
  const target=await one(e,'SELECT * FROM reports WHERE id=?',d.targetId);
  if(!target||!scope(u,target)||target.campus!==row.campus||!LIVE.has(target.status)||meters(row,target)>300)
   status(400,'Use a verified, active report within 300 metres in this review scope.');
  statusNext='duplicate';update=',duplicate_of=?';args=[target.id];break;
 }
 case 'complete':
  if(row.status!=='evidence_submitted'||!row.after_key)break;
  statusNext='completed';update=',completed=?,followup_at=?';args=[at,new Date(Date.now()+7*DAY).toISOString()];break;
 case 'reopen':
  if(row.status!=='completed'&&row.status!=='closed')break;
  statusNext='verified';update=',completed=NULL,followup_at=NULL,assignee=NULL';break;
 case 'close':
  if(row.status!=='completed'||!row.followup_at||row.followup_at>at)status(409,'Record a follow-up after the seven-day check is due.');
  statusNext='closed';update=',followup_at=NULL';break;
 default:status(400,'Choose a valid review action.');
 }
 if(!statusNext)status(409,'That action is not available in this report’s current status.');
 // Update and audit are one database batch. The audit row is written only
 // when this transition was the immediately preceding successful SQL write.
 const result=await e.DB.batch([
  statement(e,`UPDATE reports SET status=?,updated=?${update??''} WHERE id=? AND status=? AND updated=? RETURNING *`,statusNext,at,...args,row.id,row.status,row.updated),
  statement(e,'INSERT INTO activity_log(id,report_id,actor,action,note,at) SELECT ?,?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),row.id,u.id,d.action,reason,at)
 ]);
 const updated=result[0].results?.[0];
 if(!updated)status(409,'This report changed. Reload and try again.');
 return j({report:reviewReport(updated)});
}
async function screen(e,id){
 if(!knownId(id))return;
 const row=await one(e,"UPDATE reports SET screening='processing',screened_at=? WHERE id=? AND screening='pending' RETURNING *",now(),id);
 if(!row)return;
 let outcome='manual review';
 if(e.AI&&e.VISION_MODEL&&Date.parse(row.created)>Date.now()-15*60000){
  try{
   const limit=Number(e.VISION_DAILY_CAP??12);
   if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('Vision cap not set');
   const quota=await one(e,`INSERT INTO screening_budget VALUES(?,1)
      ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<? RETURNING used`,now().slice(0,10),limit);
   const f=quota?await e.PHOTOS.get(row.photo_key):null;
   if(f){
    const image=Array.from(new Uint8Array(await f.arrayBuffer()));
    let timer;
   const requested=Number(e.VISION_TIMEOUT_MS??12000);
   const limitMs=Number.isFinite(requested)?Math.max(100,Math.min(15000,Math.trunc(requested))):12000;
   const start=e.AI.run(e.VISION_MODEL,{image,prompt:'Classify only visible material. Return exactly one label: plastic, cans, mixed waste, unrelated, uncertain. Do not infer authenticity, location, time or identity.',max_tokens:16});
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Inference deadline')),limitMs);});
    let result;
    try{result=await Promise.race([start,deadline]);}finally{clearTimeout(timer);}
    const label=String(result?.response??'').trim().toLowerCase().replace(/[.]+$/,'');
    outcome=['plastic','cans','mixed waste','unrelated','uncertain'].includes(label)?label:'uncertain';
   }
  }catch{}
 }
 await run(e,"UPDATE reports SET screening=?,screened_at=? WHERE id=? AND screening='processing'",outcome,now(),id);
}
const isDev=(e,url)=>String(e.DEV_AUTH)==='1'&&(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
export default {
 async fetch(r,e,ctx){
  try{
   const url=new URL(r.url),p=url.pathname;
   if(!p.startsWith('/api/')&&!p.startsWith('/auth/'))return e.ASSETS.fetch(r);
   if(!['GET','POST'].includes(r.method))status(405,'Method not allowed.');
   safeReq(r,url);
   if(p==='/api/map'&&r.method==='GET')return await readHeatmap(e,r);
   if(p==='/api/health'&&r.method==='GET')return j({ok:true});
   const u=await getUser(r,e);
   if(p==='/api/preflight')return await preflightRoute(r,e,u,photo);
   if(p==='/api/session'&&r.method==='GET')return j({user:u,dev:isDev(e,url)});
   const auth=await authRoute(r,e,p,u);
   if(auth)return auth;
   const assetsRoute=await assetsManagementRoute(r,e,p,u);if(assetsRoute)return assetsRoute;
   const hotspots=await hotspotRoute(r,e,p,u);if(hotspots)return hotspots;
   const documents=await documentationRoute(r,e,p,u);if(documents)return documents;
   const nss=await nssRoute(r,e,p,u);
   if(nss)return nss;
   const campaign=await interventionRoute(r,e,p,u);
   if(campaign)return campaign;
   const plan=await planningRoute(r,e,p,u);
   if(plan)return plan;
   if(p==='/api/admin/publish-report'&&r.method==='POST')return await reportUpload(r,e,u,ctx,true);
   if(p==='/api/reports'&&r.method==='POST')return await reportUpload(r,e,u,ctx);
   if(p==='/api/reports/mine'&&r.method==='GET'){
    userRequired(u);
    return j({reports:(await many(e,`SELECT a.*,b.status AS canonical_status,b.completed AS canonical_completed FROM reports a LEFT JOIN reports b ON a.duplicate_of=b.id WHERE a.owner=? ORDER BY a.created DESC LIMIT 100`,u.id)).map(publicReport)});
   }
   if(p==='/api/work'&&r.method==='GET'){
    userRequired(u);if(u.role!=='student')status(403,'Student access required.');
    return j({reports:(await many(e,"SELECT * FROM reports WHERE assignee=? AND campus=? AND status IN ('assigned','evidence_submitted') ORDER BY created DESC LIMIT 100",u.id,u.campus)).map(reviewReport)});
   }
   if(p.startsWith('/api/cleanup/')&&r.method==='POST')return await cleanup(r,e,u,p.slice(13));
   if(p.startsWith('/api/evidence/')&&r.method==='GET')return await evidence(r,e,u,p.slice(14),url);
   if(p==='/api/students'&&r.method==='GET'){
    staffRequired(u);
    const campus=u.role==='admin'?url.searchParams.get('campus')||e.PILOT_CAMPUS:u.campus;
    return j({students:campus?await listStudents(e,campus):[]});
   }
   if(p==='/api/review'){
    staffRequired(u);
    if(r.method==='POST')return await review(r,e,u);
    return j({reports:(await many(e,`SELECT * FROM reports WHERE (?='admin' OR campus=?) AND status NOT IN ('rejected','duplicate')
      ORDER BY CASE status WHEN 'queued' THEN 0 WHEN 'evidence_submitted' THEN 1 ELSE 2 END,created DESC LIMIT 100`,u.role,u.campus)).map(reviewReport)});
   }
   if(p==='/api/impact'&&r.method==='GET'){
    staffRequired(u);
    const agg=await one(e,`SELECT SUM(CASE WHEN status IN ('completed','closed') THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN status='completed' AND followup_at<=? THEN 1 ELSE 0 END) AS rechecksDue,
      AVG(CASE WHEN verified_at IS NOT NULL THEN (julianday(verified_at)-julianday(created))*1440 END) AS reviewMinutes
      FROM reports WHERE (?='admin' OR campus=?)`,now(),u.role,u.campus);
    const recurring=await one(e,`SELECT COUNT(DISTINCT activity_log.report_id) AS n FROM activity_log
      JOIN reports ON reports.id=activity_log.report_id WHERE action='reopen' AND (?='admin' OR campus=?)`,u.role,u.campus);
    return j({completed:agg?.completed??0,rechecksDue:agg?.rechecksDue??0,reviewMinutes:agg?.reviewMinutes==null?null:Math.round(agg.reviewMinutes),reopened:recurring.n});
   }
   if(p==='/api/bins'&&r.method==='POST'){
    userRequired(u);if(u.role!=='admin')status(403,'Administrator access required.');
    const d=await body(r),[lat,lon]=latlon(d.lat,d.lon),name=clean(d.name,80),responsible=clean(d.responsible,120);
    if(!name||!responsible||d.confirmed!==true)status(400,'Confirm a site and who will empty this bin.');
    const id=crypto.randomUUID();
    await run(e,'INSERT INTO bins VALUES(?,?,?,?,?,?)',id,name,lat,lon,responsible,now());
    return j({bin:{id,name,lat,lon}},201);
   }
   return j({error:'This page or action does not exist.'},404);
  }catch(ex){return j({error:ex.status?ex.message:'CleanLoop could not finish that request. Please retry.'},ex.status??503);}
 },
 async queue(batch,e){for(const entry of batch.messages){try{await screen(e,entry.body?.id);entry.ack();}catch{entry.retry();}}},
 async scheduled(event,e){
  if(!event?.cron||event.cron==='0,30 * * * *')return await refreshHeatmap(e,event?.scheduledTime??Date.now());
  await run(e,"UPDATE reports SET screening='manual review' WHERE screening='processing' AND screened_at<?",new Date(Date.now()-2*60000).toISOString());
  for(const r of await many(e,"SELECT id FROM reports WHERE screening='pending' AND created<=? ORDER BY created LIMIT 15",new Date(Date.now()-120000).toISOString()))await screen(e,r.id);}
};
