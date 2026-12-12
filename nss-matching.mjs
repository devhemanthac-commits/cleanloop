// A campus service area is a routing hint only, never student assignment or identity proof.
const route = "/api/nss/units";
const campusId = /^[A-Za-z0-9_-]{1,128}$/;
const sql = (db, query, ...args) => db.prepare(query).bind(...args);
const first = (db, query, ...args) => sql(db,query,...args).first();
const list = async (db, query, ...args) => (await sql(db,query,...args).all()).results;
const validLocation = (lat,lon) => Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
const validRadius = r => Number.isFinite(r)&&r>=0.1&&r<=25;
const rad = x => x*Math.PI/180;
const km = (lat,lon,x,y) => {
  const a = Math.sin(rad(x-lat)/2)**2 + Math.cos(rad(lat))*Math.cos(rad(x))*Math.sin(rad(y-lon)/2)**2;
  return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
};

// These server-only outcomes distinguish a legacy installation from an inactive or uncovered service area.
export async function resolveCampusMatch(env,lat,lon){
  if (!validLocation(lat,lon)) return {campus:null,configured:true};
  const present = await list(env.DB,`SELECT campus,lat,lon,radius_km,active
    FROM nss_service_areas ORDER BY campus COLLATE BINARY`);
  let choice = null, best = Infinity;
  for (const unit of present) {
    if (unit.active!==1||!validLocation(unit.lat,unit.lon)||!validRadius(unit.radius_km)) continue;
    const distance = km(lat,lon,unit.lat,unit.lon);
    // Stable campus-ID ordering breaks coincident/near-identical distance ties.
    if (distance<=unit.radius_km && distance<best-0.000001) {
      choice=unit.campus;
      best=distance;
    }
  }
  return {campus:choice,configured:present.length>0};
}
export async function matchCampus(env,lat,lon){
  return (await resolveCampusMatch(env,lat,lon)).campus;
}
export async function nssZonesConfigured(env){
  return Boolean(await first(env.DB,"SELECT campus FROM nss_service_areas LIMIT 1"));
}

const unitView = row => ({
  campus:row.campus,name:row.name,lat:row.lat,lon:row.lon,radiusKm:row.radius_km,
  active:row.active===1,updatedAt:row.updated_at
});
const json = (data,status=200,headers={}) => new Response(JSON.stringify(data),{status,headers:{
  "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
  "X-Content-Type-Options":"nosniff",...headers
}});
const reject = (message,status) => json({error:message},status);
async function body(req) {
  const cap=2048, declared=req.headers.get("Content-Length");
  if (declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>cap)) throw Error();
  if (!req.body) throw Error();
  const reader=req.body.getReader();let n=0;
  const bytes=new Uint8Array(cap);
  for(;;){
    const {done,value}=await reader.read();
    if(done) break;
    if(n+value.length>cap){ await reader.cancel();throw Error();}
    bytes.set(value,n);n+=value.length;
  }
  const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,n)));
  if(!data||typeof data!=="object"||Array.isArray(data)) throw Error();
  return data;
}

export async function nssRoute(request,env,path,user){
  if(path!==route) return null;
  if(!user) return reject("Sign in first.",401);
  if(user.role!=="admin") return reject("Only administrators can manage NSS service areas.",403);
  if(!["GET","POST"].includes(request.method)) return json({error:"Method not allowed."},405,{Allow:"GET, POST"});
  try {
    if(request.method==="GET") {
      const rows=await list(env.DB,`SELECT z.*,c.name FROM nss_service_areas z
        JOIN auth_colleges c ON c.id=z.campus ORDER BY c.name,z.campus`);
      return json({units:rows.map(unitView)});
    }
    const origin = new URL(request.url).origin;
    if(request.headers.get("Origin")!==origin ||
       ![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))) return reject("Request origin refused.",403);
    if(request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json") return reject("Send JSON.",415);
    let data;
    try{data=await body(request);}catch{return reject("Invalid request data.",400);}
    const {campus,lat,lon,radiusKm,active}=data;
    if(typeof campus!=="string"||!campusId.test(campus)||!validLocation(lat,lon)||!validRadius(radiusKm)||typeof active!=="boolean")
      return reject("Choose a college, valid coordinates, a radius from 0.1 to 25 km, and an active state.",400);
    const target=await first(env.DB,"SELECT name FROM auth_colleges WHERE id=?",campus);
    if(!target) return reject("College not found.",404);
    const stamp=new Date().toISOString();
    const updated=await first(env.DB,`INSERT INTO nss_service_areas(campus,lat,lon,radius_km,active,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(campus) DO UPDATE SET lat=excluded.lat,lon=excluded.lon,
      radius_km=excluded.radius_km,active=excluded.active,updated_at=excluded.updated_at RETURNING *`,
      campus,lat,lon,radiusKm,active?1:0,stamp);
    return json({unit:unitView({...updated,name:target.name})});
  } catch {
    return reject("Could not manage NSS service areas right now.",500);
  }
}
