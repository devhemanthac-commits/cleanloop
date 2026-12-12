import {verifyFirebaseToken,verifyFirebaseAccount} from './firebase-verifier.mjs';
import {privateEvidence} from './storage.mjs';
import {createFirebaseSession} from '../auth.mjs';
import {firebaseConfig} from './firebase-config.js';

const MODEL='@cf/meta/llama-3.2-11b-vision-instruct';
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const canonical=(url,env)=>url.protocol==='https:'&&url.origin===env.AUTH_ORIGIN;
let initialized;
async function schemaReady(db,schema,profile){
 if(initialized===true)return true;
 await db.prepare('CREATE TABLE IF NOT EXISTS cleanloop_releases (name TEXT PRIMARY KEY)').run();
 const done=await db.prepare('SELECT name FROM cleanloop_releases').all();
 const existing=new Set(done.results.map(r=>r.name));
 if(existing.has('public-v1')){
  if(!existing.has('public-v2-college'))await db.batch([...profile.map(s=>db.prepare(s)),q(db,'INSERT OR IGNORE INTO cleanloop_releases VALUES(?)','public-v2-college')]);
  initialized=true;return true;
 }
 const width=20;
 for(let i=0;i<schema.length;i+=width){
  const stage='public-v1:'+i;
  if(existing.has(stage))continue;
  const last=i+width>=schema.length;
  await db.batch([...schema.slice(i,i+width).map(s=>db.prepare(s)),q(db,'INSERT OR IGNORE INTO cleanloop_releases VALUES(?)',stage),
   ...(last?[q(db,'INSERT OR IGNORE INTO cleanloop_releases VALUES(?)','public-v1')]:[])]);
  return false; // The next request applies the independent profile migration.
 }
 return false;
}
async function tokenExchange(request,env){
 if(request.method!=='POST'||request.headers.get('Origin')!==env.AUTH_ORIGIN||![null,'same-origin','none'].includes(request.headers.get('Sec-Fetch-Site')))return json({error:'Request origin refused.'},403);
 const token=(request.headers.get('Authorization')||'').slice('Bearer '.length);
 if(!(request.headers.get('Authorization')||'').startsWith('Bearer ')||!token||token.length>16000)return json({error:'Sign in first.'},401);
 try{
  let identity;
  try{identity=await verifyFirebaseToken(token,firebaseConfig.projectId);}
  catch{identity=await verifyFirebaseAccount(token,firebaseConfig.projectId,firebaseConfig.apiKey);}
  return await createFirebaseSession(request,env,identity);
 }catch{return json({error:'Sign-in could not be verified. Please try again.'},401);}
}
async function maintain(env){
 const at=Date.now(), bucket=Math.floor(at/300000);
 const lease=await q(env.DB,`INSERT INTO cleanloop_maintenance VALUES('cleanup',?)
  ON CONFLICT(key) DO UPDATE SET checked=excluded.checked WHERE cleanloop_maintenance.checked<excluded.checked
  RETURNING checked`,bucket).first();
 if(!lease)return;
 await env.PHOTOS.expire();
 await q(env.DB,'DELETE FROM auth_sessions WHERE expiry<=?',Math.floor(at/1000)).run();
 await q(env.DB,"UPDATE reports SET screening='manual review' WHERE screening IN ('pending','processing')").run();
 await refreshHeatmap(env,at);
}
export function pagesHandler(core,schema,refresh,profile){
 refreshHeatmap=refresh;
 return {async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  if(!canonical(url,env))return json({error:'Not found.'},404);
  if(/^\/(?:auth\/|api\/dev\/|sample-(before|after)\.jpg|layout-check\.html|_worker\.js)/.test(path))return json({error:'Not found.'},404);
  if(!path.startsWith('/api/'))return env.ASSETS.fetch(request);
  if(!env.CL_PROD_DB||!env.CLEANLOOP_OWNER_EMAIL||!firebaseConfig.projectId)return json({error:'Production setup is not ready.'},503);
  try{
   if(!await schemaReady(env.CL_PROD_DB,schema,profile))return json({error:'Production setup is not ready.'},503);
   const local={...env,DB:env.CL_PROD_DB,PHOTOS:privateEvidence(env.CL_PROD_DB),DEV_AUTH:'0',VISION_MODEL:env.CLEANLOOP_AI_ENABLED==='1'?MODEL:undefined};
   if(path==='/api/firebase/session')return tokenExchange(request,local);
   if(path==='/api/production-status'&&request.method==='GET')return json({release:'cleanloop-real-v2',intake:env.CLEANLOOP_INTAKE==='open',photoCheck:env.CLEANLOOP_AI_ENABLED==='1'&&Boolean(env.AI)});
   const upload=request.method==='POST'&&(path==='/api/reports'||path==='/api/admin/publish-report'||path==='/api/preflight'||path.startsWith('/api/cleanup/'));
   if(upload&&env.CLEANLOOP_INTAKE!=='open')return json({error:'Report intake is not open.'},503);
   if(!env.AI||env.CLEANLOOP_AI_ENABLED!=='1'){local.AI=undefined;local.PREFLIGHT_SIGNING_KEY=undefined;}
   if(path==='/api/map'&&request.method==='GET')ctx.waitUntil(maintain(local).catch(()=>{}));
   return await core.fetch(request,local,ctx);
  }catch{return json({error:'CleanLoop could not finish that request. Please retry.'},503);}
 }};
}
let refreshHeatmap;
