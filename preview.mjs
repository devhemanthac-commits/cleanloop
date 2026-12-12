const SAFE_HEADERS={'Content-Security-Policy':"default-src 'self'; script-src 'self' https://unpkg.com; style-src 'self' https://unpkg.com 'unsafe-inline'; img-src 'self' blob: data: https://tile.openstreetmap.org https://unpkg.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",'Referrer-Policy':'strict-origin-when-cross-origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'geolocation=(self), camera=(self), microphone=()'};
let lastSeed=0;
const sql=(e,q,...a)=>e.DB.prepare(q).bind(...a);
async function seed(e){
 if(Date.now()-lastSeed<60_000)return;
 const ready=await sql(e,"SELECT campus FROM nss_service_areas WHERE campus='vvce-demo'").first();
 if(!ready){
  const ts=(d)=>new Date(Date.now()-d*86400000).toISOString();
  const photo=Uint8Array.from(atob(ASSETS['/sample-before.jpg'].body),c=>c.charCodeAt(0));
  await e.PHOTOS.put('seed/before.jpg',photo,{httpMetadata:{contentType:'image/jpeg'}});
  const tx=[sql(e,"INSERT OR IGNORE INTO auth_colleges VALUES('vvce-demo','Demo College','vvce.test')"),
   sql(e,"INSERT OR IGNORE INTO nss_service_areas VALUES('vvce-demo',12.33,76.64,7,1,?)",ts(0)),
   sql(e,"INSERT OR IGNORE INTO bins VALUES('seed-bin','Sample public bin',12.321,76.624,'Demo only',?)",ts(30))];
  for(const [i,lat,lon,days] of [[1,12.327,76.652,10],[2,12.327,76.652,7],[3,12.341,76.644,8],[4,12.341,76.644,4]]){
   const id='955e7000-1000-4000-8000-'+String(i).padStart(12,'0');
   tx.push(sql(e,`INSERT OR IGNORE INTO reports(id,owner,nonce,campus,lat,lon,note,photo_key,status,screening,created,updated,verified_at)
     VALUES(?,'seed:demo',?,'vvce-demo',?,?,'Illustrative verified observation','seed/before.jpg','verified','manual review',?,?,?)`,id,id,lat,lon,ts(days),ts(days),ts(days)));
  }
  await e.DB.batch(tx);
 }
 lastSeed=Date.now();
}
export default {async fetch(request,raw,ctx){
 const url=new URL(request.url);
 // Do not move this replica to public access. Test roles are available only
 // only on this loopback origin; production source is separate.
 if(url.origin!==PREVIEW_ORIGIN)return new Response('Local test origin only.',{status:403});
 const env={DB:raw.DB,PHOTOS:raw.PHOTOS,DEV_AUTH:'1',PILOT_CAMPUS:'vvce-demo',PILOT_BOUNDS:'12.26,76.56,12.42,76.72',
 ASSETS:{fetch(r){
  const route=new URL(r.url),path=route.pathname,item=ASSETS[path];
  if(!item)return new Response('Page not found.',{status:404,headers:SAFE_HEADERS});
  const body=item.encoding==='base64'?Uint8Array.from(atob(item.body),x=>x.charCodeAt(0)):item.body;
  const frame=path==='/'&&route.searchParams.get('layout-frame')==='1';
  const policy=frame?SAFE_HEADERS['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'"):SAFE_HEADERS['Content-Security-Policy'];
  return new Response(r.method==='HEAD'?null:body,{headers:{...SAFE_HEADERS,'Content-Security-Policy':policy,'Content-Type':item.type,'Cache-Control':'private, no-store'}});
 }}};
 env.REPORT_QUEUE={send:data=>core.queue({messages:[{body:data,ack(){},retry(){throw Error('Temporary queue issue');}}]},env)};
 if(url.pathname.startsWith('/auth/'))return new Response('This private preview has test accounts only.',{status:404,headers:SAFE_HEADERS});
 if(url.pathname==='/api/map'){
  try{await seed(env);await __heatmap.refreshHeatmap(env);}catch{}
 }
 const response=await core.fetch(request,env,ctx);
 // The platform also gates API calls. Disable any cache shared across testers.
 const headers=new Headers(response.headers);
 headers.set('Cache-Control','private, no-store');
 for(const [key,val] of Object.entries(SAFE_HEADERS))if(!headers.has(key))headers.set(key,val);
 return new Response(response.body,{status:response.status,headers});
}};
