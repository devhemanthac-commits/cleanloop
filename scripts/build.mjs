import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync} from 'node:fs';
const languageModules=['kannada','hindi','marathi','gujarati','bengali','locale-core','translations'];
const ids=[...languageModules,'auth','nss-matching','heatmap','interventions','planning','preflight','documentation','hotspots','assets-management','worker'];
const read=p=>readFileSync(p,'utf8');
const varName=id=>'__'+id.replaceAll('-','_');
const known=(id)=>{if(!ids.includes(id))throw Error('Unknown module '+id);return varName(id);};
let bundle='';
for(const id of ids){
 let s=read(languageModules.includes(id)?'public/'+id+'.js':id+'.mjs');
 const exports=[...s.matchAll(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/gm)].map(x=>x[1]);
 s=s.replace(/^import \{([^}]+)\} from ['"]\.\/([^'"]+)\.mjs['"];\s*$/gm,(_,$1,$2)=>'const {'+$1+'}='+known($2)+';');
 s=s.replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
 s=s.replace(/^import \{([^}]+)\} from ['\"]\.\/(?:public\/)?([a-z-]+)\.js['\"];\s*$/gm,(_,$1,$2)=>'const {'+$1+'}='+known($2)+';');
 if(id==='worker'){s=s.replace(/^export default /m,'const coreWorker=');exports.push('coreWorker');}
 if(/^(?:export|import)\s/gm.test(s))throw Error('Unbundled import/export in '+id);
 bundle+='const '+varName(id)+'=(()=>{\n'+s+'\nreturn {'+exports.join(',')+'};\n})();\n';
}
const assets={};
for(const [f,type] of Object.entries({'index.html':'text/html; charset=utf-8','layout-check.html':'text/html; charset=utf-8','styles.css':'text/css; charset=utf-8','app.js':'text/javascript; charset=utf-8','camera.js':'text/javascript; charset=utf-8','profile-flow.js':'text/javascript; charset=utf-8','prevention.js':'text/javascript; charset=utf-8','offline-drafts.js':'text/javascript; charset=utf-8','intelligence.js':'text/javascript; charset=utf-8','assets-management.js':'text/javascript; charset=utf-8','local-qr.js':'text/javascript; charset=utf-8','language.js':'text/javascript; charset=utf-8',...Object.fromEntries(languageModules.map(name=>[name+'.js','text/javascript; charset=utf-8'])),'sample-before.jpg':'image/jpeg','sample-after.jpg':'image/jpeg'})){
 const encoding=type==='image/jpeg'?'base64':'utf8';
 assets[f==='index.html'?'/':'/'+f]={type,encoding,body:readFileSync('public/'+f,encoding)};
}
bundle+='\nconst PREVIEW_ORIGIN='+JSON.stringify('http://127.0.0.1:8789')+';\nconst ASSETS='+JSON.stringify(assets)+';\nconst core=__worker.coreWorker;\n'+read('preview.mjs');
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',bundle);
cpSync('drizzle','dist/drizzle',{recursive:true});
