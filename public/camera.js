const unavailable='No camera is available. You can choose a photo instead.';
const blocked='Camera access is blocked. Allow it in your browser or choose a photo.';
const busy='The camera could not start. Close other camera apps or choose a photo.';
const waiting='Allow camera access when your browser asks.';
const ready='Camera ready. Take a photo when you are ready.';
const failed='Could not capture a photo. Try again or choose a photo.';
export function cameraMessage(error){
 if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(error?.name))return blocked;
 if(['NotFoundError','DevicesNotFoundError','OverconstrainedError'].includes(error?.name))return unavailable;
 return busy;
}
function stopStream(stream){for(const track of stream?.getTracks()||[])track.stop();}
export function mountReportCamera({open,panel,video,capture,close,status,getMedia,save,encode,canOpen=()=>true,canCapture=()=>true}){
 let stream=null,revision=0,pending=false,capturing=false;
 const message=text=>{status.textContent=text;};
 function stop({restore=false}={}){
  revision++;pending=false;capturing=false;
  stopStream(stream);stream=null;
  video.srcObject=null;video.hidden=true;capture.disabled=true;panel.hidden=true;open.setAttribute('aria-expanded','false');message('');
  if(restore)open.focus();
 }
 function show(){panel.hidden=false;open.setAttribute('aria-expanded','true');}
 function sync(){
  const usable=!!stream&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0;
  capture.disabled=!usable||capturing;
  if(usable&&!capturing)message(ready);
 }
 async function start(){
  if(!canOpen()||pending||stream)return;
  show();
  if(!getMedia){message(unavailable);return;}
  const id=++revision;pending=true;message(waiting);
  try{
   const next=await getMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(revision!==id){stopStream(next);return;}
   if(!next?.getVideoTracks().length){stopStream(next);message(unavailable);return;}
   stream=next;
   for(const track of stream.getVideoTracks())track.addEventListener?.('ended',()=>{
    if(revision!==id)return;
    stop();show();message(busy);
   },{once:true});
   video.srcObject=stream;video.hidden=false;
   await video.play();if(revision===id)sync();
  }catch(error){
   if(revision!==id)return;
   stop();show();message(cameraMessage(error));
  }finally{if(revision===id)pending=false;}
 }
 async function take(){
  if(capture.disabled||!stream||capturing||!canCapture())return;
  const id=revision;capturing=true;capture.disabled=true;
  try{
   const photo=await encode(video);
   if(revision!==id)return;
   if(!photo)throw Error();
   stop({restore:true});
   await save(photo);
  }catch{
   if(revision!==id)return;
   capturing=false;sync();message(failed);
  }
 }
 open.addEventListener('click',start);
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();stop({restore:true});}});
 close.addEventListener('click',()=>stop({restore:true}));
 capture.addEventListener('click',take);
 video.addEventListener('loadeddata',sync);video.addEventListener('canplay',sync);
 stop();
 return {stop,start,take};
}
export function encodeCameraFrame(video,createCanvas=()=>document.createElement('canvas')){
 const w=video.videoWidth,h=video.videoHeight;
 if(!w||!h)return Promise.resolve(null);
 const limit=Math.min(1,1440/Math.max(w,h)),canvas=createCanvas();
 canvas.width=Math.max(1,Math.round(w*limit));canvas.height=Math.max(1,Math.round(h*limit));
 const context=canvas.getContext('2d',{alpha:false});
 if(!context)return Promise.resolve(null);
 context.drawImage(video,0,0,canvas.width,canvas.height);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
}
