const KEY='cleanloop-drafts-v1';
const AGE=24*60*60*1000;
function open(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB)return reject(Error('Draft storage is unavailable on this browser.'));
  const r=indexedDB.open(KEY,1);
  r.onupgradeneeded=()=>r.result.createObjectStore('drafts',{keyPath:'user'});
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Draft storage is unavailable.'));
 });
}
async function transaction(mode,operate){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('drafts',mode),bucket=tx.objectStore('drafts'),req=operate(bucket);
  tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(Error('Could not finish saving the draft.'));
 });}finally{db.close();}
}
export async function storeDraft(user,{photo,key,lat,lon,note}){
 if(!user||!(photo instanceof Blob)||photo.size>1500000||photo.type!=='image/jpeg'||!/^[a-f0-9-]{36}$/i.test(key??''))throw Error('Take or choose a photo first.');
 await transaction('readwrite',s=>s.put({user,photo,key,lat,lon,note:String(note||'').slice(0,180),expires:Date.now()+AGE}));
}
export async function loadDraft(user){
 const x=await transaction('readonly',s=>s.get(user));
 if(x&&(!Number.isSafeInteger(x.expires)||x.expires<=Date.now())){await clearSavedDraft(user);return null;}
 return x??null;
}
export async function clearSavedDraft(user){if(user)await transaction('readwrite',s=>s.delete(user));}
