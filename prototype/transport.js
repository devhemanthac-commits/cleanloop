/** Only this browser tab has access to its private demo worker. */
let worker;
const pending=new Map();
let next=0;
function getWorker(){
 if(worker)return worker;
 worker=new Worker('/prototype-engine.js',{type:'module',name:'cleanloop-local-prototype'});
 worker.onmessage=e=>{
  const result=e.data, request=pending.get(result.id);
  if(!request)return;
  pending.delete(result.id);clearTimeout(request.timer);
  request.resolve(new Response(result.bytes,{status:result.status,headers:result.headers}));
 };
 worker.onerror=()=>{
  for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error('Could not reach CleanLoop. Please retry.'));}
  pending.clear();worker.terminate();worker=null;
 };
 return worker;
}
export function prototypeFetch(path,options={}){
 const url=new URL(path,location.origin);
 if(url.origin!==location.origin)throw Error('External requests are not allowed.');
 if(!url.pathname.startsWith('/api/'))return fetch(url,options);
 return new Promise((resolve,reject)=>{
  const id=++next, instance=getWorker();
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('Could not reach CleanLoop. Please retry.'));},20000);
  pending.set(id,{resolve,reject,timer});
  instance.postMessage({id,path:url.pathname+url.search,method:options.method,headers:[...new Headers(options.headers)],body:options.body??null});
 });
}
export async function prototypeUpload(path,blob,headers,progress){
 progress(20);
 const response=await prototypeFetch(path,{method:'POST',body:blob,headers:{'Content-Type':'image/jpeg',...headers}});
 progress(100);
 const data=await response.json();
 if(!response.ok||data.error)throw Error(data.error||'Upload did not complete. Retry the same draft.');
 return data;
}
// Export links normally navigate to API routes. Here they produce only a local file.
document.addEventListener('click',async e=>{
 const a=e.target.closest('a[data-doc-link]');if(!a)return;
 e.preventDefault();
 const url=new URL(a.href,location.origin);
 try{
  const response=await prototypeFetch(url);
  if(!response.ok)throw Error();
  let blob;
  if(url.searchParams.get('format')==='print'){
   let html=await response.text();
   for(const [whole,source] of [...html.matchAll(/src="(\/api\/evidence\/[^"]+)"/g)]){
    const f=await prototypeFetch(source);
    if(!f.ok){html=html.replace(whole,'');continue;}
    const bytes=new Uint8Array(await f.arrayBuffer());let bin='';
    for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
    html=html.replace(whole,'src="data:image/jpeg;base64,'+btoa(bin)+'"');
   }
   blob=new Blob([html],{type:'text/html;charset=utf-8'});
  }else blob=await response.blob();
  const ext={print:'html',csv:'csv',geojson:'geojson'}[url.searchParams.get('format')]||'txt';
  const address=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=address;link.download='cleanloop-demo-report.'+ext;link.click();
  setTimeout(()=>URL.revokeObjectURL(address),60000);
 }catch{
  const feedback=document.getElementById('feedback');
  if(feedback){feedback.textContent='Could not reach CleanLoop. Please retry.';feedback.hidden=false;}
 }
});
