import {DatabaseSync} from 'node:sqlite';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import worker from '../worker.mjs';
const root=new URL('../',import.meta.url);
class SQLite {
 constructor(db){this.db=db;}
 prepare(sql){
  const statement=this.db.prepare(sql);
  return {bind:(...params)=>{
   const invoke=(kind)=>statement[kind](...params);
   return {first:async()=>invoke('get')??null,all:async()=>({results:invoke('all')}),run:async()=>({meta:invoke('run')}),
    sync:()=>statement.columns().length?{results:invoke('all')}:{meta:invoke('run')}};
  }};
 }
 async batch(statements){
  this.db.exec('BEGIN');
  try{const out=statements.map(s=>s.sync());this.db.exec('COMMIT');return out;}
  catch(e){this.db.exec('ROLLBACK');throw e;}
 }
}
const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/prevention.js':'prevention.js','/styles.css':'styles.css','/favicon.svg':'favicon.svg'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
export async function localEnv({dbPath=':memory:',imageDir=null,ai=null,allMigrations=false}={}){
 const sqlite=new DatabaseSync(dbPath);
 sqlite.exec('PRAGMA foreign_keys=ON');
 const core=['0000_auth','0001_reports','0002_heatmap','0003_nss-matching','0004_interventions','0008_college_profiles'];
 const later=['0005_preflight','0006_hotspots','0007_assets_management'];
 sqlite.exec('CREATE TABLE IF NOT EXISTS _local_migrations(name TEXT PRIMARY KEY)');
 const applied=sqlite.prepare('SELECT 1 FROM _local_migrations WHERE name=?');
 for(const schema of [...core,...(allMigrations?later:[])]){
  if(applied.get(schema))continue;
  const ddl=await readFile(new URL('drizzle/'+schema+'.sql',root),'utf8');
  sqlite.exec('BEGIN');
  try{sqlite.exec(ddl);sqlite.prepare('INSERT INTO _local_migrations VALUES(?)').run(schema);sqlite.exec('COMMIT');}
  catch(e){sqlite.exec('ROLLBACK');throw e;}
 }
 const mem=new Map();
 if(imageDir)await mkdir(imageDir,{recursive:true});
 const keyPath=key=>{
  if(!(/^[a-f0-9-]+\/(?:initial|after-[a-f0-9-]+)\.jpg$/.test(key)||key==='seed/before.jpg'))throw Error('Invalid photo key');
  return resolve(imageDir,key.replace('/','__'));
 };
 const e={
  DEV_AUTH:'1',PILOT_CAMPUS:'vvce-demo',PILOT_BOUNDS:'12.26,76.56,12.42,76.72',
  DB:new SQLite(sqlite),
  ASSETS:{async fetch(r){
   const f=files[new URL(r.url).pathname];
   if(!f)return new Response('Page not found',{status:404});
   try{return new Response(await readFile(new URL('public/'+f,root)),{headers:{'Content-Type':types[extname(f)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
   catch{return new Response('Page not found',{status:404});}
  }},
  PHOTOS:{async put(key,value){
   if(imageDir){const {writeFile}=await import('node:fs/promises');await writeFile(keyPath(key),value,{mode:0o600});}
   else mem.set(key,value);
  },async get(key){
   const v=imageDir?await readFile(keyPath(key)).catch(()=>null):mem.get(key);
   if(!v)return null;
   return {body:v,arrayBuffer:async()=>new Uint8Array(v).buffer};
  },async delete(key){
   if(imageDir){const {unlink}=await import('node:fs/promises');await unlink(keyPath(key)).catch(()=>{});}
   else mem.delete(key);
  }},
  ...(ai?{AI:ai,VISION_MODEL:'local-test-vision'}:{})
 };
 // Runs exactly the normal queue consumer, without any external AI or account.
 e.REPORT_QUEUE={send:async data=>worker.queue({messages:[{body:data,ack(){},retry(){throw Error('Local screening failed');}}]},e)};
 return {env:e,sqlite,worker};
}
