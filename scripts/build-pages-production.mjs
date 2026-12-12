import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
if(!process.argv[2])throw Error('Pass a Firebase web configuration module outside the repository.');
const {firebaseConfig:config}=await import(pathToFileURL(resolve(process.argv[2])).href);
if(!config||!['apiKey','authDomain','projectId','appId'].every(k=>typeof config[k]==='string'&&config[k]))throw Error('Firebase configuration is incomplete.');
const client=Object.fromEntries(['apiKey','authDomain','projectId','appId','messagingSenderId','storageBucket','measurementId'].filter(k=>typeof config[k]==='string').map(k=>[k,config[k]]));
if(!/^[a-z0-9-]+\.firebaseapp\.com$/.test(client.authDomain))throw Error('Unexpected Firebase auth domain.');
const out=resolve('dist/pages-production');
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
const raw=await readFile('dist/server/index.js','utf8'), end=raw.indexOf('\nconst PREVIEW_ORIGIN=');
if(end<0)throw Error('Invalid core build.');
let worker=raw.slice(0,end);
const module=(id,s)=>{
 const exports=[...s.matchAll(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/gm)].map(x=>x[1]);
 return 'const '+id+'=(()=>{\n'+s.replace(/^export\s+(?=(?:(?:async\s+)?function|const))/gm,'')+'\nreturn {'+exports.join(',')+'};\n})();\n';
};
worker+=module('__firebase_verifier',await readFile('pages-production/firebase-verifier.mjs','utf8'));
worker+=module('__private_evidence',await readFile('pages-production/storage.mjs','utf8'));
const schema=[];
for(const f of ['0000_auth','0001_reports','0002_heatmap','0003_nss-matching','0004_interventions','0005_preflight','0006_hotspots','0007_assets_management']){
 schema.push(...(await readFile('drizzle/'+f+'.sql','utf8')).split('--> statement-breakpoint').map(t=>t.trim()).filter(Boolean));
}
schema.push(...(await readFile('pages-production/schema.sql','utf8')).split('--> statement-breakpoint').map(t=>t.trim()).filter(Boolean));
let handler=await readFile('pages-production/pages.mjs','utf8');
handler=handler.replace(/^import .+\n/gm,'');
worker+='const firebaseConfig='+JSON.stringify(client)+';\nconst {verifyFirebaseToken,verifyFirebaseAccount}=__firebase_verifier;\nconst {privateEvidence}=__private_evidence;\nconst {createFirebaseSession}=__auth;\n'+handler.replace(/^export function /m,'function ');
const profile=(await readFile('drizzle/0008_college_profiles.sql','utf8')).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean);
worker+='\nexport default pagesHandler(__worker.coreWorker,'+JSON.stringify(schema)+',__heatmap.refreshHeatmap,'+JSON.stringify(profile)+');\n';
await mkdir(out,{recursive:true});
await cp('public',out,{recursive:true});
for(const f of ['sample-before.jpg','sample-after.jpg','layout-check.html'])await rm(resolve(out,f),{force:true});
await writeFile(resolve(out,'_worker.js'),worker);
await writeFile(resolve(out,'firebase-config.js'),'export const firebaseConfig='+JSON.stringify(client)+';\n');
await cp('pages-production/identity.js',resolve(out,'identity.js'));
await cp('pages-production/client.js',resolve(out,'firebase-client.js'));
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('Production UI source anchor missing: '+a);return s.replace(a,b);};
let app=await readFile('public/app.js','utf8');
const imports="import {productionSignInMarkup,bindProductionSignIn,restoreFirebaseSession,endFirebaseSession} from './firebase-client.js';\n";
app=imports+app;
app=replace(app,"let mapTag='', preflightResult=", "let release={intake:false,photoCheck:false};\nlet mapTag='', preflightResult=");
app=replace(app,"const isCommunity=view==='report'&&!!photo;","const isCommunity=release.photoCheck===true&&view==='report'&&!!photo;");
app=replace(app,"$('report-form').hidden=!member;","$('report-form').hidden=!member||!release.intake;");
app=replace(app,"$('report-auth').innerHTML=member?'':signInPrompt('Sign in to submit and track a report.');","$('report-auth').innerHTML=member?(release.intake?'':'<p>Report intake is not open.</p>'):signInPrompt('Sign in to submit and track a report.');");
app=replace(app,"$('sample-photo').hidden=!dev;","// No sample controls in the production package.");
const photoStart=app.indexOf("$('sample-photo').addEventListener('click'");
const photoEnd=app.indexOf('function upload(url,blob,headers,update){',photoStart);
if(photoStart<0||photoEnd<0)throw Error('Could not remove sample-only handler.');
app=app.slice(0,photoStart)+app.slice(photoEnd);
app=app.replace('Save this test photo privately and publish only an approximate hotspot area.','Save the photo privately and publish only an approximate hotspot area.').replace('Save this test photo and pin privately for staff review.','Save the photo and exact pin privately for staff review. Only an approximate verified area is shared.').replace('Test after-photo','After-cleanup photo');
const account0=app.indexOf(' if(!member){\n a.innerHTML='),account1=app.indexOf(' const u=member;',account0);
if(account0<0||account1<0)throw Error('Could not replace account form.');
app=app.slice(0,account0)+` if(!member){
 a.innerHTML=productionSignInMarkup();
 bindProductionSignIn(a,async()=>{await session();await go(hrefToken()?'profile':resume||'profile');resume='';},feedback,busy);
 return;
 }
`+app.slice(account1);
app=replace(app,"await api('logout',{});draftReset();","await endFirebaseSession();await api('logout',{});draftReset();");
app=replace(app,"await languageReady;await session();await go(","await languageReady;release=await api('production-status').catch(()=>release);await session();if(!member&&await restoreFirebaseSession())await session();await go(");
app=app.replace(/const b=e\.target\.closest\('\[data-dev\]'\);[^\n]*\n busy\(b,async\(\)=>\{await api\('dev\/login'.*\n/g,'');
await writeFile(resolve(out,'app.js'),app);
let html=await readFile('public/index.html','utf8');
html=replace(html,'<span class="demo-pill">Private test</span>','');
html=replace(html,'Staging environment. Use test photos and locations, not personal or identifiable data. Do not touch hazardous waste.','Only report public locations. Keep faces, plates and home addresses out of photos. Do not touch hazardous waste.');
html=replace(html,'Use a test photo. Avoid faces, plates and street addresses.','Avoid faces, plates and street addresses.');
html=html.replace('Save this test photo and pin privately for staff review.','Save the photo and exact pin privately for staff review. Only an approximate verified area is shared.');
html=html.replace(/<button id="sample-photo".*?<img id="preview"/s,'<img id="preview"');
html=replace(html,'CleanLoop staging · Test data only. No invite emails or payments are sent.','CleanLoop · <a href="/privacy.html">Privacy and safety</a>');
await writeFile(resolve(out,'index.html'),html);
const copy=await readFile('pages-production/ui-copy.json','utf8');
const localeFile=resolve(out,'locale-core.js');
await writeFile(localeFile,replace(await readFile(localeFile,'utf8'),'const extra={','const extra={...'+JSON.stringify(JSON.parse(copy))+','));
await cp('pages-production/privacy.html',resolve(out,'privacy.html'));
await writeFile(resolve(out,'_headers'),`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Permissions-Policy: camera=(self), geolocation=(self), microphone=()
/firebase-config.js
  Cache-Control: no-cache
`);
console.log('Cloudflare Pages production package built (no samples).');
