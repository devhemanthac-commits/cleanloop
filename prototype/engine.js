import core from './prototype-core.js';
import initSqlJs from './vendor/sql-wasm.js';
import {schema} from './prototype-schema.js';

// The Worker logic receives local Web API objects. These never become HTTP calls.
const ORIGIN='http://127.0.0.1:8789';
let sessionCookie='';
const sqlReady=(async()=>{
 const SQL=await initSqlJs({locateFile:file=>new URL('./vendor/'+file,import.meta.url).href});
 const db=new SQL.Database();
 db.run('PRAGMA foreign_keys=ON;');
 for(const ddl of schema)db.run(ddl);
 function statement(sql,args){
  function read(kind){
   const prepared=db.prepare(sql);
   try{
    prepared.bind(args);
    const rows=[];
    while(prepared.step()){
     if(kind!=='run')rows.push(prepared.getAsObject());
     if(kind==='first')return rows[0];
    }
    return kind==='first'?null:{results:rows,meta:{changes:db.getRowsModified()}};
   }finally{prepared.free();}
  }
  return {first:async()=>read('first'),all:async()=>read('all'),run:async()=>read('run'),_sync:()=>read('all')};
 }
 const photos=new Map();
 return {
  DB:{
   prepare(query){return {bind:(...args)=>statement(query,args)};},
   async batch(batch){
    db.run('BEGIN');
    try{const rows=batch.map(s=>s._sync());db.run('COMMIT');return rows;}
    catch(e){db.run('ROLLBACK');throw e;}
   }
  },
  PHOTOS:{
   async put(key,value){photos.set(key,new Uint8Array(value));},
   async get(key){const bytes=photos.get(key);return bytes?{body:bytes,arrayBuffer:async()=>bytes.slice().buffer}:null;},
   async delete(key){photos.delete(key);}
  }
 };
})();
let chain=Promise.resolve();
async function serve(packet){
 const path=String(packet.path||'');
 if(!/^\/api\//.test(path))return {status:404,headers:[],bytes:null};
 const url=new URL(path,ORIGIN);
 if(url.origin!==ORIGIN||!url.pathname.startsWith('/api/'))return {status:404,headers:[],bytes:null};
 const env=await sqlReady, headers=new Headers(packet.headers);
 const method=packet.method==='POST'?'POST':'GET';
 if(sessionCookie)headers.set('X-Prototype-Cookie',sessionCookie);
 if(method==='POST')headers.set('Origin',ORIGIN);
 const raw=new Request(url,{method,...(method==='POST'&&packet.body!=null?{body:packet.body}:{})});
 const request=new Proxy(raw,{get(target,key){
  if(key==='headers')return headers;
  const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
 }});
 const ctx={waitUntil(p){Promise.resolve(p).catch(()=>{});}};
 const out=await core.fetch(request,env,ctx);
 const found=out.headers.get('X-Prototype-Session');
 if(found)sessionCookie=found.startsWith('cleanloop_auth=;')?'':found.split(';')[0];
 const returned=[...out.headers].filter(([name])=>name.toLowerCase()!=='x-prototype-session');
 const bytes=out.body?await out.arrayBuffer():null;
 return {status:out.status,headers:returned,bytes};
}
self.onmessage=e=>{
 const packet=e.data;
 const task=chain.then(()=>serve(packet));
 chain=task.catch(()=>{});
 task.then(out=>self.postMessage({id:packet.id,...out},out.bytes?[out.bytes]:[]),()=>{
  const bytes=new TextEncoder().encode(JSON.stringify({error:'Could not reach CleanLoop. Please retry.'})).buffer;
  self.postMessage({id:packet.id,status:503,headers:[['Content-Type','application/json']],bytes},[bytes]);
 });
};
