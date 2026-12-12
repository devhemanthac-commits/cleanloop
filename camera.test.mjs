import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mountReportCamera,encodeCameraFrame} from './public/camera.js';
function fixture(media,encode=async()=>new Blob(['a'],{type:'image/jpeg'})){
 const element=()=>Object.assign(new EventTarget(),{hidden:true,disabled:false,setAttribute(){},focus(){}});
 const video=Object.assign(element(),{readyState:2,videoWidth:1280,videoHeight:720,play:async()=>{}});
 let stopped=0,saved=null,last;
 const track=Object.assign(new EventTarget(),{stop(){stopped++}});
 const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
 const open=element(),panel=element(),capture=element(),close=element(),status=element();
 const camera=mountReportCamera({open,panel,video,capture,close,status,
 getMedia:media===null?null:async options=>{last=options;return media?media(stream):stream;},
 encode,save:async photo=>{saved=photo;}});
 return {camera,open,panel,video,capture,close,status,stream,stopped:()=>stopped,saved:()=>saved,last:()=>last};
}
test('Take photo requests video only; capture creates a local image and releases the camera',async()=>{
 const f=fixture();
 await f.camera.start();
 assert.deepEqual(f.last(),{video:{facingMode:{ideal:'environment'}},audio:false});
 assert.equal(f.video.srcObject,f.stream);
 assert.equal(f.capture.disabled,false);
 await f.camera.take();
 assert.equal(f.saved().type,'image/jpeg');
 assert.equal(f.stopped(),1);
 assert.equal(f.video.srcObject,null);
 assert.equal(f.panel.hidden,true);
});
test('closing while permission is pending releases even a late stream',async()=>{
 let finish;
 const f=fixture(stream=>new Promise(r=>{finish=()=>r(stream);}));
 const starting=f.camera.start();
 f.camera.stop();
 finish();await starting;
 assert.equal(f.stopped(),1);
 assert.equal(f.panel.hidden,true);
 assert.equal(f.saved(),null);
});
test('denied camera shows a fallback rather than saving a file or switching inputs',async()=>{
 const f=fixture(()=>{throw Object.assign(Error(),{name:'NotAllowedError'});});
 await f.camera.start();
 assert.match(f.status.textContent,/blocked.+choose a photo/);
 assert.equal(f.capture.disabled,true);
 assert.equal(f.saved(),null);
});
test('missing camera stays on the form with no capture or fake image',async()=>{
 const f=fixture(null);
 await f.camera.start();
 assert.match(f.status.textContent,/No camera/);
 assert.equal(f.panel.hidden,false);
 assert.equal(f.capture.disabled,true);
});
test('camera encoder bounds dimensions and produces JPEG',async()=>{
 const canvas={getContext:()=>({drawImage(){}}),toBlob:(fn,type)=>fn(new Blob(['a'],{type}))};
 const jpg=await encodeCameraFrame({videoWidth:3840,videoHeight:2160},()=>canvas);
 assert.equal(jpg.type,'image/jpeg');assert.equal(canvas.width,1440);assert.equal(canvas.height,810);
});
