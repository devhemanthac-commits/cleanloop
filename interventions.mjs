const write=(e,q,...a)=>e.DB.prepare(q).bind(...a);
const one=(e,q,...a)=>write(e,q,...a).first();
const all=async(e,q,...a)=>(await write(e,q,...a).all()).results;
const now=()=>new Date().toISOString();
const staff=u=>u?.role==='faculty'||u?.role==='admin';
const id=s=>typeof s==='string'&&/^[0-9a-f-]{36}$/i.test(s);
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(s)?s.trim():'';
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const fail=(status,error)=>j({error},status);
const view=x=>({id:x.id,reportId:x.report_id,kind:x.kind,state:x.state,plan:x.plan,responsible:x.responsible,
 created:x.created,decision:x.decision,decidedAt:x.decided_at,installedAt:x.installed_at,reportStatus:x.report_status??null});
async function input(r){
 if(r.headers.get('Content-Type')?.split(';')[0]!=='application/json')return null;
 const rd=r.body?.getReader();
 if(!rd)return null;
 let bytes=new Uint8Array(4096),n=0;
 try{
  for(;;){const {done,value}=await rd.read();if(done)break;
   if(n+value.length>bytes.length){await rd.cancel();return null;}
   bytes.set(value,n);n+=value.length;
  }
  const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));
  return d&&typeof d==='object'&&!Array.isArray(d)?d:null;
 }catch{return null;}
}
const cell=x=>Math.round((Math.floor(x*200)+0.5)*50)/10000;
const distance=(x,y)=>{
 const rad=Math.PI/180,a=(x.lat-y.lat)*rad,b=(x.lon-y.lon)*rad;
 const f=Math.sin(a/2)**2+Math.cos(x.lat*rad)*Math.cos(y.lat*rad)*Math.sin(b/2)**2;
 return 12742000*Math.asin(Math.min(1,Math.sqrt(f)));
};
const coord=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=max;
export async function interventionRoute(r,e,path,u){
 if(!['/api/interventions','/api/interventions/opportunities'].includes(path))return null;
 if(!u)return fail(401,'Sign in first.');
 if(!staff(u)&&u.role!=='student')return fail(403,'NSS membership is required.');
 if(path.endsWith('/opportunities')){
  if(r.method!=='GET')return fail(405,'Method not allowed.');
  if(u.role!=='student'||!u.campus)return fail(403,'Student access is required.');
  const rows=await all(e,`SELECT id,lat,lon,verified_at,status FROM reports WHERE campus=? AND status IN ('verified','completed','closed')
    ORDER BY verified_at DESC,id LIMIT 50`,u.campus);
  return j({opportunities:rows.map(x=>({id:x.id,lat:cell(x.lat),lon:cell(x.lon),verifiedAt:x.verified_at,status:x.status}))});
 }
 if(r.method==='GET'){
  const rows=await all(e,`SELECT i.*,r.status AS report_status FROM interventions i JOIN reports r ON r.id=i.report_id
   WHERE (?='admin' OR (?='faculty' AND i.campus=?) OR (?='student' AND i.campus=? AND i.student=?))
   ORDER BY CASE i.state WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,i.created DESC LIMIT 100`,
   u.role,u.role,u.campus,u.role,u.campus,u.id);
  return j({interventions:rows.map(view)});
 }
 if(r.method!=='POST')return fail(405,'Method not allowed.');
 if(r.headers.get('Origin')!==new URL(r.url).origin)return fail(403,'This action must start inside CleanLoop.');
 const d=await input(r);
 if(!d)return fail(400,'Enter the required fields.');
 if(d.action==='propose'){
  if(u.role!=='student'||!u.campus)return fail(403,'An enrolled NSS student must propose an intervention.');
  const plan=text(d.plan,280),responsible=text(d.responsible,120);
  if(!id(d.reportId)||!plan||!['cleanup','bin'].includes(d.kind)||(d.kind==='bin'&&!responsible))
   return fail(400,'Choose a site and describe the plan. Bin proposals require a named maintenance responsibility.');
  const at=now(),date=at.slice(0,10);
  const row=await one(e,`INSERT INTO interventions(id,report_id,campus,student,kind,state,plan,responsible,created)
    SELECT ?,r.id,r.campus,?,?,'pending',?,?,? FROM reports r WHERE r.id=? AND r.campus=?
     AND (r.status='verified' OR (?='bin' AND r.status IN ('completed','closed')))
     AND (?<>'bin' OR NOT EXISTS(SELECT 1 FROM interventions i WHERE i.report_id=r.id AND i.kind='bin' AND i.state IN ('approved','installed')))
     AND (SELECT COUNT(*) FROM interventions WHERE student=? AND created>=?)<8
    ON CONFLICT DO NOTHING RETURNING *`,
    crypto.randomUUID(),u.id,d.kind,plan,responsible||null,at,d.reportId,u.campus,d.kind,d.kind,u.id,date);
  return row?j({intervention:view(row)},201):fail(409,'That site is no longer eligible, you already proposed it, or your daily limit was reached.');
 }
 if(!staff(u))return fail(403,'Only faculty or administrators can decide or confirm interventions.');
 if(!id(d.id)||!['approve','decline','install'].includes(d.action))return fail(400,'Choose a valid intervention decision.');
 const at=now();
 if(d.action==='install'){
  if(!coord(d.lat,90)||!coord(d.lon,180)||d.confirmed!==true)
   return fail(400,'Enter the public bin location and confirm installation, public access and maintenance.');
  const before=await one(e,`SELECT i.id,r.lat,r.lon FROM interventions i JOIN reports r ON r.id=i.report_id
    WHERE i.id=? AND i.kind='bin' AND i.state='approved' AND (?='admin' OR i.campus=?)`,d.id,u.role,u.campus);
  if(!before)return fail(404,'Approved bin proposal not found.');
  if(distance(before,d)>500)return fail(400,'The bin must be within 500 metres of the proposed hotspot.');
  const row=await one(e,`UPDATE interventions SET state='installed',bin_lat=?,bin_lon=?,installed_at=?,installed_by=?
   WHERE id=? AND state='approved' AND kind='bin' AND (?='admin' OR campus=?) RETURNING *`,
   d.lat,d.lon,at,u.id,d.id,u.role,u.campus);
  return row?j({intervention:view(row)}):fail(409,'This proposal changed. Reload and try again.');
 }
 const reason=text(d.reason,240);
 if(!reason)return fail(400,'Add a decision note.');
 const next=d.action==='approve'?'approved':'declined';
 const row=await one(e,`UPDATE interventions SET state=?,decision=?,decided_by=?,decided_at=?
   WHERE id=? AND state='pending' AND (?='admin' OR campus=?)
   AND (?='declined' OR EXISTS(SELECT 1 FROM auth_users WHERE id=interventions.student AND role='student' AND campus=interventions.campus))
   AND (?='declined' OR kind='bin' OR EXISTS(SELECT 1 FROM reports WHERE id=interventions.report_id AND status='verified' AND campus=interventions.campus))
   AND (?='declined' OR kind<>'bin' OR NOT EXISTS(SELECT 1 FROM interventions i WHERE i.report_id=interventions.report_id AND i.id<>interventions.id AND i.kind='bin' AND i.state IN ('approved','installed')))
   RETURNING *`,next,reason,u.id,at,d.id,u.role,u.campus,next,next,next);
 return row?j({intervention:view(row)}):fail(409,'This proposal is unavailable, already decided or its cleanup case changed.');
}
