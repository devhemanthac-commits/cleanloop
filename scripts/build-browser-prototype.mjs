import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
if(!process.argv[2])throw Error('Pass the directory of an unpacked sql.js npm package.');
const pkg=resolve(process.argv[2]), out=resolve(process.argv[3]||'dist/prototype');
if(out===resolve('dist')||out===resolve('public')||out===resolve('.'))throw Error('Choose a separate prototype output directory.');
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
await mkdir(out,{recursive:true});
await cp('public',out,{recursive:true});
const core=await readFile('dist/server/index.js','utf8');
// Simulate a cookie only inside the Worker without using forbidden network cookie headers.
await writeFile(resolve(out,'prototype-core.js'),core.replaceAll('Set-Cookie','X-Prototype-Session').replaceAll('headers.get("Cookie")','headers.get("X-Prototype-Cookie")'));
const migrations=['0000_auth','0001_reports','0002_heatmap','0003_nss-matching','0004_interventions','0005_preflight','0006_hotspots','0007_assets_management','0008_college_profiles'];
const schema=await Promise.all(migrations.map(f=>readFile('drizzle/'+f+'.sql','utf8')));
await writeFile(resolve(out,'prototype-schema.js'),'export const schema='+JSON.stringify(schema)+';\n');
await cp('prototype/engine.js',resolve(out,'prototype-engine.js'));
await cp('prototype/transport.js',resolve(out,'prototype-transport.js'));
await cp('prototype/_headers',resolve(out,'_headers'));
await mkdir(resolve(out,'vendor'),{recursive:true});
await cp(resolve(pkg,'dist/sql-wasm.wasm'),resolve(out,'vendor/sql-wasm.wasm'));
await cp(resolve(pkg,'LICENSE'),resolve(out,'vendor/sql.js-LICENSE.txt'));
const sqljs=await readFile(resolve(pkg,'dist/sql-wasm.js'),'utf8');
await writeFile(resolve(out,'vendor/sql-wasm.js'),'let module;\n'+sqljs+'\nexport default initSqlJs;\n');
const replace=(s,before,after)=>{if(!s.includes(before))throw Error('Prototype source adapter anchor missing: '+before);return s.replace(before,after);};
let app=await readFile('public/app.js','utf8');
app="import {prototypeFetch as fetch,prototypeUpload} from './prototype-transport.js';\n"+app;
app=replace(app,"const isCommunity=view==='report'&&!!photo;","const isCommunity=false; // Hosted AI is not enabled in this browser-only build.");
app=replace(app," const url=new URL(result.inviteUrl,location.origin);"," const url=new URL(result.inviteUrl,location.origin);if(url.origin==='http://127.0.0.1:8789'){url.protocol=location.protocol;url.host=location.host;}");
const a=app.indexOf('function upload(url,blob,headers,update){'),b=app.indexOf("$('report-form').addEventListener('submit'",a);
if(a<0||b<a)throw Error('Upload anchor missing');
app=app.slice(0,a)+"function upload(url,blob,headers,update){return prototypeUpload(url,blob,{...headers,...(csrf?{'X-CSRF-Token':csrf}:{})},update);}\n"+app.slice(b);
await writeFile(resolve(out,'app.js'),app);
let html=await readFile('public/index.html','utf8');
html=replace(html,'>Private test</span>','>Browser prototype</span>');
html=replace(html,'Staging environment. Use test photos and locations, not personal or identifiable data. Do not touch hazardous waste.','Browser-only test. Use sample data. Reports and photos stay in this tab and reset on refresh. There is no cloud AI or real sign-in.');
html=replace(html,'CleanLoop staging · Test data only. No invite emails or payments are sent.','Browser-only test. Use sample data. Reports and photos stay in this tab and reset on refresh. There is no cloud AI or real sign-in.');
await writeFile(resolve(out,'index.html'),html);
const additions={
 'Browser prototype':['ಬ್ರೌಸರ್ ಪ್ರಾಯೋಗಿಕ ಆವೃತ್ತಿ','ब्राउज़र प्रोटोटाइप','ब्राउझर प्रायोगिक आवृत्ती','બ્રાઉઝર પ્રોટોટાઇપ','ব্রাউজার প্রোটোটাইপ'],
 'Browser-only test. Use sample data. Reports and photos stay in this tab and reset on refresh. There is no cloud AI or real sign-in.':[
  'ಬ್ರೌಸರ್‌ನಲ್ಲಿನ ಪರೀಕ್ಷೆ ಮಾತ್ರ. ಮಾದರಿ ಮಾಹಿತಿ ಬಳಸಿ. ವರದಿಗಳು ಮತ್ತು ಚಿತ್ರಗಳು ಈ ಟ್ಯಾಬ್‌ನಲ್ಲೇ ಇರುತ್ತವೆ; ಪುಟ ಮರುತೆರೆದರೆ ಅಳಿಯುತ್ತವೆ. ಕ್ಲೌಡ್ AI ಅಥವಾ ನಿಜವಾದ ಸೈನ್ ಇನ್ ಇಲ್ಲ.',
  'सिर्फ़ ब्राउज़र में परीक्षण। नमूना डेटा इस्तेमाल करें। रिपोर्ट और फ़ोटो इसी टैब में रहती हैं और रीफ़्रेश पर मिट जाती हैं। क्लाउड AI या वास्तविक साइन-इन नहीं है।',
  'फक्त ब्राउझरमधील चाचणी. नमुना डेटा वापरा. नोंदी व फोटो याच टॅबमध्ये राहतात आणि रिफ्रेश केल्यावर मिटतात. क्लाउड AI किंवा खरे साइन-इन नाही.',
  'માત્ર બ્રાઉઝરમાં પરીક્ષણ. નમૂનાનો ડેટા વાપરો. અહેવાલો અને ફોટા આ ટૅબમાં જ રહે છે અને રિફ્રેશ કરતાં સાફ થાય છે. ક્લાઉડ AI કે ખરેખર સાઇન-ઇન નથી.',
  'শুধু ব্রাউজারে পরীক্ষা। নমুনা তথ্য ব্যবহার করুন। রিপোর্ট ও ছবি এই ট্যাবেই থাকে এবং রিফ্রেশ করলে মুছে যায়। ক্লাউড AI বা আসল সাইন-ইন নেই।']
};
const copy=resolve(out,'locale-core.js');
await writeFile(copy,replace(await readFile(copy,'utf8'),'const extra={','const extra={...'+JSON.stringify(additions)+','));
console.log('Browser-local CleanLoop prototype built.');
