import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {localEnv} from '../support/local-adapter.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
const {default:preview}=await import('../dist/server/index.js');
const origin='http://127.0.0.1:8789';
await mkdir('.local-data',{mode:0o700,recursive:true});
const {env}=await localEnv({
 dbPath:'.local-data/cleanloop.sqlite',imageDir:'.local-data/evidence',allMigrations:true
});
createServer(async(req,res)=>{
 try{
  if(req.headers.host!=='127.0.0.1:8789'){res.writeHead(421).end();return;}
  const url=new URL(req.url,origin);
  if(url.origin!==origin){res.writeHead(400).end();return;}
  const method=req.method??'GET',init={method,headers:req.headers};
  if(!['GET','HEAD'].includes(method)){init.body=Readable.toWeb(req);init.duplex='half';}
  const out=await preview.fetch(new Request(url,init),env,{waitUntil(p){Promise.resolve(p).catch(()=>{});}});
  const headers=Object.fromEntries(out.headers);
  const cookies=out.headers.getSetCookie();
  if(cookies.length)headers['set-cookie']=cookies;
  res.writeHead(out.status,headers);
  if(out.body)Readable.fromWeb(out.body).pipe(res);else res.end();
 }catch{
  if(!res.headersSent)res.writeHead(500);
  res.end('Local CleanLoop request was not completed.');
 }
}).listen(8789,'127.0.0.1',()=>console.log('CleanLoop test app: '+origin+' (synthetic data only)'));
