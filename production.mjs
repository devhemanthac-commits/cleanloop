import worker from './worker.mjs';
const MODEL='@cf/meta/llama-3.2-11b-vision-instruct';
const disabled=message=>Response.json({error:message},{status:503,headers:{'Cache-Control':'no-store'}});
const safe=(r,e)=>{
 const url=new URL(r.url);
 return url.protocol==='https:'&&url.origin===e.AUTH_ORIGIN;
};
export default {
 async fetch(r,env,ctx){
  if(!safe(r,env))return new Response('Unknown CleanLoop origin.',{status:404});
  const url=new URL(r.url),path=url.pathname;
  const builtInTest=path==='/api/dev/login'||path==='/sample-before.jpg'||path==='/sample-after.jpg'||path==='/layout-check.html';
  if(builtInTest)return new Response('Not found.',{status:404});
  if(path.startsWith('/api/')||path.startsWith('/auth/')){
   if(!env.DB)return disabled('Account storage is not configured.');
   if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET||!env.GOOGLE_ADMIN_SUB)
    return disabled('Production identity has not been configured.');
   const acceptsPhoto=r.method==='POST'&&(path==='/api/reports'||path==='/api/admin/publish-report'||path==='/api/preflight'||path.startsWith('/api/cleanup/'));
   if(acceptsPhoto&&(env.EVIDENCE_MODE!=='approved-pilot'||!env.PHOTOS||!env.REPORT_QUEUE))
    return disabled('Real photo intake is not enabled.');
  }
  if(!path.startsWith('/api/')&&!path.startsWith('/auth/')){
   const response=await env.ASSETS.fetch(r),headers=new Headers(response.headers);
   headers.set('X-Content-Type-Options','nosniff');
   headers.set('Permissions-Policy','camera=(self), geolocation=(self), microphone=()');
   return new Response(response.body,{status:response.status,headers});
  }
  return worker.fetch(r,{...env,VISION_MODEL:MODEL,DEV_AUTH:'0'},ctx);
 },
 queue(batch,env){
  // Without a user's preflight opt-in, background triage stays manual.
  return worker.queue(batch,{...env,AI:undefined,VISION_MODEL:undefined});
 },
 scheduled(event,env){
  return worker.scheduled(event,{...env,AI:undefined,VISION_MODEL:undefined});
 }
};
