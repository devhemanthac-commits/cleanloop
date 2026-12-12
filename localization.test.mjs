import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serverCopy,serverError,serverCatalog} from './public/translations.js';
const file=n=>readFileSync(new URL(n,import.meta.url),'utf8');
const scripts={kn:/[\u0C80-\u0CFF]/,hi:/[\u0900-\u097F]/,mr:/[\u0900-\u097F]/,gu:/[\u0A80-\u0AFF]/,bn:/[\u0980-\u09FF]/};
const normalize=s=>s.replaceAll('&amp;','&').replace(/\s+/g,' ').trim();
const base=serverCatalog('kn');
const uiModules=['app.js','assets-management.js','intelligence.js','prevention.js','offline-drafts.js','local-qr.js'];
const templateCopy=uiModules.flatMap(name=>{
 const source=file('./public/'+name);
 const matches=[
  ...[...source.matchAll(/>([A-Za-z][^<>\n]+)</g)].map(m=>m[1]),
  ...[...source.matchAll(/(?:aria-label|placeholder|alt|title)="([^"]+)"/g)].map(m=>m[1]),
  ...[...source.matchAll(/(?:feedback\(|throw Error\(|textContent=)(['`])([^'`\n]+[.?!…])\1/g)].map(m=>m[2])
 ];
 return matches.map(normalize).filter(s=>!/[/=#{}'"`]|^OpenStreetMap$|^example\.edu$/.test(s));
});
const dynamic=[
 'Community member','Administrator','Queued','Verified','Profile saved.','Review decision recorded.',
 'No eligible verified hotspots yet.','No confirmed bins in this scope.','Loading hotspot history…',
 'Student intervention proposals (2 pending)','2 verified areas · 1 bins · updates only after an eligible change at a half-hour checkpoint.',
 'Submitted 2026-12-11 19:02 · Completed 2026-12-11 19:13','Uploading 29%…','Photo ready · 29 KB. Embedded metadata removed.',
 'The photo appears related to waste. Staff still review it before publication. Suggested category: metal.',
 'Llama pre-check: relevant · mixed','1 proposed · ₹2,000 estimated · 83.3% modeled coverage',
 'NSS reports and data exports','Waste report','Report progress','Log inspection','A required field is missing.'
];
for(const [lang,script] of Object.entries(scripts)){
 test(lang+': catalog covers all shared copy and first-party HTML labels',()=>{
  const index=file('./public/index.html');const knownExternal=new Set(['CleanLoop','English']);
  const manifest=[...index.matchAll(/>([^<>]+)</g),...index.matchAll(/(?:aria-label|placeholder|alt)="([^"]+)"/g)];
  const visible=manifest.map(x=>normalize(x[1])).filter(s=>/[A-Za-z]/.test(s)&&!knownExternal.has(s));
  assert.ok(visible.length>65);
  const d=serverCatalog(lang);
  const missing=[...new Set([...visible,...templateCopy,...base.keys()])].filter(s=>!script.test(serverCopy(s,lang)));
  assert.deepEqual(missing,[]);
  for(const [key,value] of d){assert.ok(key&&value,'blank '+key);assert.doesNotMatch(value,/\|/);}
 });
 test(lang+': dynamic states, formatting and errors render in the chosen language',()=>{
  for(const s of dynamic){
   const translated=serverCopy(s,lang);assert.match(translated,script,s);assert.equal(serverCopy(s,'en'),s);
  }
  assert.match(serverError('A browser-specific network failure',lang),script);
  assert.equal(serverCopy('Mysuru - user-entered text',lang),'Mysuru - user-entered text');
  assert.equal(serverCopy('  Take photo  ',lang),'  '+serverCopy('Take photo',lang)+'  ');
 });
}
test('locale validation safely rejects unsupported values',()=>{
 assert.equal(serverCopy('Report waste','invalid locale'),'Report waste');
 assert.equal(serverCopy('Report waste',{}),'Report waste');
 assert.equal(serverCopy('Report waste','__proto__'),'Report waste');
});
test('language selection changes current text without replacing an open form or user text',async()=>{
 const original={document:globalThis.document,NodeFilter:globalThis.NodeFilter,MutationObserver:globalThis.MutationObserver,localStorage:globalThis.localStorage};
 let setLocale;
 const saved=new Map();
 const picker={value:'en',addEventListener(kind,fn){if(kind==='change')setLocale=fn;},removeAttribute(){},setAttribute(){}};
 const heading={nodeType:1,matches:()=>false,closest:()=>null,hasAttribute:()=>false};
 const copy={nodeType:3,data:'A cleaner street starts here.',parentElement:heading};
 const note={nodeType:3,data:'Report waste',parentElement:{closest:()=>true}};
 const form={value:'My original note'};
 const body={nodeType:1,matches:()=>false,closest:()=>null,hasAttribute:()=>false};
 const root={lang:'en'};
 try{
  globalThis.document={body,title:'',documentElement:root,querySelector:()=>null,getElementById:id=>id==='language'?picker:null,
   createTreeWalker:()=>{const n=[heading,copy,note];return {nextNode:()=>n.shift()};},dispatchEvent(){}};
  globalThis.NodeFilter={SHOW_ELEMENT:1,SHOW_TEXT:4};
  globalThis.MutationObserver=class {observe(){}};
  globalThis.localStorage={setItem:(key,v)=>saved.set(key,v),getItem:key=>saved.get(key)};
  const browser=await import('./public/language.js?switch-regression');
  await browser.installLanguage();
  assert.equal(root.lang,'en');
  for(const lang of ['kn','hi','mr','gu','bn','en']){
   picker.value=lang;setLocale();
   for(let i=0;i<20&&root.lang!==lang;i++)await new Promise(resolve=>setImmediate(resolve));
   assert.equal(root.lang,lang);
   assert.equal(copy.data,serverCopy('A cleaner street starts here.',lang));
   assert.equal(note.data,'Report waste');
   assert.equal(form.value,'My original note');
   assert.equal(saved.get('cleanloop-language'),lang);
  }
 }finally{
  for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v;
 }
});
