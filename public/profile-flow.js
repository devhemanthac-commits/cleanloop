/** A saved member sees their details until they explicitly start editing. */
export function createProfileFlow(){
 let draft=null;
 const value=s=>typeof s==='string'?s:'';
 const saved=user=>!!value(user?.name).trim();
 function open(user){draft={step:0,name:value(user?.name),city:value(user?.city)};}
 function read(user){
  if(!draft&&saved(user))return {mode:'summary',name:value(user.name),city:value(user.city)};
  if(!draft)open(user);
  return {mode:'wizard',canCancel:saved(user),...draft};
 }
 return {
  read,edit:open,
  next(name){if(!draft||!value(name).trim())return false;draft={...draft,name:name.trim(),step:1};return true;},
  back(city){if(draft)draft={...draft,city:value(city),step:0};},
  payload(city){return draft?.step===1?{name:draft.name,city:value(city).trim()}:null;},
  reset(){draft=null;}
 };
}
