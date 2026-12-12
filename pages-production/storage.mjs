const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const blobs='cleanloop_evidence';
export function privateEvidence(db){
 const limit=1_500_000;
 function accepted(key){return /^[a-f0-9-]{36}\/(?:initial|after-[a-f0-9-]{36})\.jpg$/.test(key);}
 function binary(value){
  if(value instanceof Uint8Array)return value;
  if(value instanceof ArrayBuffer)return new Uint8Array(value);
  if(Array.isArray(value))return Uint8Array.from(value);
  if(value?.type==='Buffer'&&Array.isArray(value.data))return Uint8Array.from(value.data);
  return null;
 }
 return {
  async put(key,value){
   const data=binary(value);
   if(!accepted(key)||!data||!data.length||data.length>limit)throw Error('Invalid evidence');
   await q(db,`INSERT INTO ${blobs}(object_key,body,bytes,expires) VALUES(?,?,?,?)`,key,data,data.byteLength,Date.now()+30*86400000).run();
  },
  async get(key){
   if(!accepted(key))return null;
   const row=await q(db,`SELECT body FROM ${blobs} WHERE object_key=? AND expires>?`,key,Date.now()).first();
   const body=binary(row?.body);
   return body?{body,arrayBuffer:async()=>body.slice().buffer}:null;
  },
  async delete(key){if(accepted(key))await q(db,`DELETE FROM ${blobs} WHERE object_key=?`,key).run();},
  async expire(){await q(db,`DELETE FROM ${blobs} WHERE object_key IN (SELECT object_key FROM ${blobs} WHERE expires<=? ORDER BY expires LIMIT 12)`,Date.now()).run();}
 };
}
