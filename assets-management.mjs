import {resolveCampusMatch} from './nss-matching.mjs';

const zonePrefix='/api/zones',binPrefix='/api/bins/registry';
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const db=(e,query,...params)=>e.DB.prepare(query).bind(...params);
const one=(e,q,...p)=>db(e,q,...p).first();
const rows=async(e,q,...p)=>(await db(e,q,...p).all()).results;
const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const error=(status,message)=>Object.assign(new Error(message),{status});
const fail=(status,message)=>{throw error(status,message);};
const staff=u=>['faculty','admin'].includes(u?.role);
const instant=()=>new Date().toISOString();
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const recordId=v=>typeof v==='string'&&idPattern.test(v);
function requireUser(u){if(!u)fail(401,'Sign in first.');}
function requireStaff(u){requireUser(u);if(!staff(u))fail(403,'A coordinator or administrator is required.');}
function safeBody(request){
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')fail(415,'Send a JSON object.');
 const declared=Number(request.headers.get('Content-Length'));
 if(declared>4096)fail(413,'This request is too large.');
 return (async()=>{
 const reader=request.body?.getReader();if(!reader)fail(400,'Provide request details.');
 let length=0;const decoder=new TextDecoder();let text='';
 for(;;){const next=await reader.read();if(next.done)break;
 length+=next.value.length;if(length>4096){await reader.cancel();fail(413,'This request is too large.');}
 text+=decoder.decode(next.value,{stream:true});}
 let v;try{v=JSON.parse(text+decoder.decode());}catch{fail(400,'Invalid JSON.');}
 if(!v||Array.isArray(v)||typeof v!=='object')fail(400,'Provide request details.');return v;
 })();
}
function metres(a,b){
 const rad=n=>n*Math.PI/180;
 const h=Math.sin(rad(a.lat-b.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(a.lon-b.lon)/2)**2;
 return 12_742_000*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
function coverage(e){
 const values=String(e.PILOT_BOUNDS||'').split(',');if(values.length!==4||values.some(v=>!v.trim()))return null;
 const r=values.map(Number);
 return r.every(Number.isFinite)&&r[0]<r[2]&&r[1]<r[3]&&r[0]>=-90&&r[2]<=90&&r[1]>=-180&&r[3]<=180?r:null;
}
function zoneExtent(lat,lon,radius){
 const degree=radius/110_000;
 const pole=Math.max(Math.abs(lat-degree),Math.abs(lat+degree));
 const cos=Math.cos(pole*Math.PI/180);
 if(pole>=89||cos<.015)fail(400,'Choose a zone away from the poles.');
 const latitude=degree,longitude=degree/cos;
 const ext={south:lat-latitude,west:lon-longitude,north:lat+latitude,east:lon+longitude};
 if(ext.west<=-180||ext.east>=180)fail(400,'This zone crosses the international date line.');
 return ext;
}
async function assertZoneArea(e,campus,lat,lon,ext){
 const area=await one(e,'SELECT lat,lon,radius_km,active FROM nss_service_areas WHERE campus=?',campus);
 if(area?.active===1){
  const corners=[{lat:ext.south,lon:ext.west},{lat:ext.north,lon:ext.east},{lat:ext.south,lon:ext.east},{lat:ext.north,lon:ext.west}];
  if(corners.every(c=>metres(area,c)<=area.radius_km*1000))return;
 }else if(!area&&campus===e.PILOT_CAMPUS){
  const bounds=coverage(e);
  if(bounds&&ext.south>=bounds[0]&&ext.west>=bounds[1]&&ext.north<=bounds[2]&&ext.east<=bounds[3])return;
 }
 fail(400,'The full zone must fit inside your active NSS unit’s service area.');
}
const zoneView=r=>({id:r.id,campus:r.campus,name:r.name,lat:r.center_lat,lon:r.center_lon,radiusM:r.radius_m,plan:r.plan,status:r.status,decisionReason:r.decision_reason,createdAt:r.created_at,updatedAt:r.updated_at});
async function zoneRoute(request,e,path,u){
 requireUser(u);
 if(u.role!=='student'&&!staff(u))fail(403,'Only NSS students and staff use Adopt-a-Zone.');
 if(path===zonePrefix&&request.method==='GET'){
  const list=await rows(e,`SELECT * FROM adopted_zones WHERE
  (?='admin' OR (?='faculty' AND campus=?) OR (?='student' AND campus=? AND student=?)) ORDER BY updated_at DESC LIMIT 100`,u.role,u.role,u.campus,u.role,u.campus,u.id);
  const grouped=new Map();
  if(list.length){
   const checks=await rows(e,`SELECT zone_id,note,created_at FROM (
    SELECT zone_id,note,created_at,row_number() OVER(PARTITION BY zone_id ORDER BY created_at DESC,id DESC) AS position
    FROM zone_checks WHERE zone_id IN (${list.map(()=>'?').join(',')}))
    WHERE position<=3`,...list.map(z=>z.id));
   for(const c of checks){if(!grouped.has(c.zone_id))grouped.set(c.zone_id,[]);grouped.get(c.zone_id).push({note:c.note,createdAt:c.created_at});}
  }
  return reply({zones:list.map(r=>({...zoneView(r),checks:grouped.get(r.id)||[]}))});
 }
 if(request.method!=='POST')fail(405,'Method not allowed.');
 const data=await safeBody(request);
 if(path===zonePrefix){
  if(u.role!=='student'||!u.campus)fail(403,'A student in an approved NSS unit must propose the zone.');
  const name=str(data.name,80),plan=str(data.plan,400),lat=data.lat,lon=data.lon,r=data.radiusM;
  if(!name||!plan||!num(lat,-89,89)||!num(lon,-180,180)||!Number.isInteger(r)||!num(r,50,750))fail(400,'Enter a name, mapped center, radius of 50–750 m and a maintenance plan.');
  const {south,west,north,east}=zoneExtent(lat,lon,r);
  await assertZoneArea(e,u.campus,lat,lon,{south,west,north,east});
  const id=crypto.randomUUID(),when=instant();
  const out=await one(e,`INSERT INTO adopted_zones(id,campus,student,name,center_lat,center_lon,radius_m,south,west,north,east,plan,status,created_at,updated_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'proposed',?,? WHERE (SELECT COUNT(*) FROM adopted_zones WHERE student=? AND status IN ('proposed','adopted'))<5 RETURNING *`,
   id,u.campus,u.id,name,lat,lon,r,south,west,north,east,plan,when,when,u.id);
  if(!out)fail(409,'You can have up to five open zone proposals or assignments.');
  return reply({zone:zoneView(out)},201);
 }
 if(!recordId(data.id))fail(400,'Choose a zone.');
 const zone=await one(e,'SELECT * FROM adopted_zones WHERE id=?',data.id);
 if(!zone||(!staff(u)?zone.student!==u.id||zone.campus!==u.campus:u.role!=='admin'&&zone.campus!==u.campus))fail(404,'Zone not found.');
 if(path===zonePrefix+'/check'){
  const note=str(data.note,400);
  if(zone.status!=='adopted'||!note)fail(400,'Choose an active zone and record what was checked.');
  const when=instant();
  const checked=await one(e,`INSERT INTO zone_checks(id,zone_id,actor,note,created_at)
    SELECT ?,id,?,?,? FROM adopted_zones WHERE id=? AND status='adopted' RETURNING id`,crypto.randomUUID(),u.id,note,when,zone.id);
  if(!checked)fail(409,'This zone is no longer active.');
  return reply({check:{note,createdAt:when}},201);
 }
 if(path===zonePrefix+'/decision'){
  requireStaff(u);
  const action=data.action,reason=str(data.reason,300),next={approve:'adopted',decline:'declined',end:'ended'}[action];
  if(!Object.hasOwn({approve:1,decline:1,end:1},action)||!reason)fail(400,'Choose a valid decision and enter a reason.');
  const previous=action==='end'?'adopted':'proposed';
  if(action==='approve')await assertZoneArea(e,zone.campus,zone.center_lat,zone.center_lon,zone);
  // Database-side exclusion in the same atomic mutation, including neighboring units.
  const updated=await one(e,`UPDATE adopted_zones AS current SET status=?,decision_reason=?,updated_at=?
   WHERE id=? AND status=? AND (? <> 'adopted' OR NOT EXISTS(SELECT 1 FROM adopted_zones other
    WHERE other.id<>current.id AND other.status='adopted' AND other.south<=current.north AND other.north>=current.south
    AND other.west<=current.east AND other.east>=current.west)) RETURNING *`,
   next,reason,instant(),zone.id,previous,next);
  if(!updated)fail(409,'This zone changed or could overlap an adopted zone. Choose a smaller or different area.');
  return reply({zone:zoneView(updated)});
 }
 fail(404,'Not found.');
}
const registrySelect=`SELECT b.id,b.name,b.lat,b.lon,b.created,r.capacity_litres,r.status,r.maintenance_plan,r.updated_at
 FROM bins b LEFT JOIN bin_registry r ON r.bin_id=b.id`;
const publicBin=b=>({id:b.id,name:b.name,lat:b.lat,lon:b.lon,status:b.status||'active'});
const staffBin=b=>({...publicBin(b),capacityLitres:b.capacity_litres,maintenancePlan:b.maintenance_plan||'',registeredAt:b.created,updatedAt:b.updated_at||null,
 scanPath:'/#bin='+encodeURIComponent(b.id)});
async function canManageBin(e,u,b,areas){
 if(u?.role==='admin')return true;
 if(u?.role!=='faculty'||!u.campus)return false;
 if(areas?.length){
  let winner=null,best=Infinity;
  for(const area of areas){
   if(area.active!==1)continue;
   const d=metres(area,b);
   if(d<=area.radius_km*1000&&d<best-.001){winner=area.campus;best=d;}
  }
  return winner===u.campus;
 }
 if(!areas){const match=await resolveCampusMatch(e,b.lat,b.lon);if(match.configured)return match.campus===u.campus;}
 const box=coverage(e);
 return !!box&&u.campus===e.PILOT_CAMPUS&&b.lat>=box[0]&&b.lon>=box[1]&&b.lat<=box[2]&&b.lon<=box[3];
}
async function binRoute(request,e,path,u){
 if(path===binPrefix){
  if(request.method!=='GET')fail(405,'Method not allowed.');
  requireStaff(u);
  const bins=await rows(e,registrySelect+' ORDER BY b.created DESC LIMIT 200');
  const areas=u.role==='faculty'?await rows(e,'SELECT campus,lat,lon,radius_km,active FROM nss_service_areas ORDER BY campus COLLATE BINARY'):null;
  const allowed=[];
  for(const b of bins)if(await canManageBin(e,u,b,areas))allowed.push(staffBin(b));
  return reply({bins:allowed});
 }
 const suffix=path.slice(binPrefix.length+1);
 const [id,action,extra]=suffix.split('/');
 if(!recordId(id)||extra||!(action===undefined||action==='inspect'))fail(404,'Bin not found.');
 const bin=await one(e,registrySelect+' WHERE b.id=?',id);
 if(!bin)fail(404,'Bin not found.');
 if(request.method==='GET'&&action===undefined)return reply({bin:publicBin(bin)});
 requireStaff(u);
 if(!await canManageBin(e,u,bin))fail(404,'Bin not found in this review scope.');
 if(request.method==='GET'&&action==='inspect'){
  const result=await rows(e,'SELECT condition,note,created_at FROM bin_inspections WHERE bin_id=? ORDER BY created_at DESC LIMIT 25',id);
  return reply({inspections:result.map(x=>({condition:x.condition,note:x.note,createdAt:x.created_at}))});
 }
 if(request.method!=='POST')fail(405,'Method not allowed.');
 const data=await safeBody(request),when=instant();
 if(action==='inspect'){
  const condition=data.condition,note=str(data.note,400);
  if(!['clear','overflowing','damaged','missing'].includes(condition)||!note)fail(400,'Choose the bin condition and add a note.');
  await db(e,'INSERT INTO bin_inspections VALUES(?,?,?,?,?,?)',crypto.randomUUID(),id,u.id,condition,note,when).run();
  return reply({inspection:{condition,note,createdAt:when}},201);
 }
 const capacity=data.capacityLitres,status=data.status,plan=str(data.maintenancePlan,400);
 if((capacity!==null&&(!Number.isInteger(capacity)||!num(capacity,1,5000)))||!['active','needs_service','inactive'].includes(status)||!plan)
  fail(400,'Set a valid condition, a maintenance plan, and capacity in litres (or null if unknown).');
 await db(e,`INSERT INTO bin_registry VALUES(?,?,?,?,?) ON CONFLICT(bin_id) DO UPDATE SET
  capacity_litres=excluded.capacity_litres,status=excluded.status,maintenance_plan=excluded.maintenance_plan,updated_at=excluded.updated_at`,id,capacity,status,plan,when).run();
 return reply({bin:staffBin(await one(e,registrySelect+' WHERE b.id=?',id))});
}
export async function assetsManagementRoute(request,env,path,user){
 const isZone=[zonePrefix,zonePrefix+'/decision',zonePrefix+'/check'].includes(path);
 const isBin=path===binPrefix||path.startsWith(binPrefix+'/');
 if(!isZone&&!isBin)return null;
 try{
  if(!['GET','POST'].includes(request.method))fail(405,'Method not allowed.');
  if(request.method==='POST'){
   const url=new URL(request.url);
   if(request.headers.get('Origin')!==url.origin||!['same-origin','none',null].includes(request.headers.get('Sec-Fetch-Site')))fail(403,'Request origin refused.');
  }
  return await(isZone?zoneRoute(request,env,path,user):binRoute(request,env,path,user));
 }catch(ex){return reply({error:ex.status?ex.message:'Asset management is temporarily unavailable.'},ex.status||503);}
}
