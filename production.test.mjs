import assert from 'node:assert/strict';
import test from 'node:test';
import prod from './production.mjs';
const origin='https://cleanloop-production.example';
const ctx={waitUntil(){}};
test('public release disables demo login and cannot accept real photos without production bindings and approval',async()=>{
 const e={AUTH_ORIGIN:origin,DEV_AUTH:'1',DB:{},ASSETS:{fetch:()=>new Response('<html>CleanLoop</html>')}};
 const req=(path,opts)=>new Request(origin+path,opts);
 assert.equal((await prod.fetch(new Request('https://elsewhere.example/'),e,ctx)).status,404);
 assert.equal((await prod.fetch(req('/api/dev/login',{method:'POST'}),e,ctx)).status,404);
 assert.equal((await prod.fetch(req('/sample-before.jpg'),e,ctx)).status,404);
 const locked=await prod.fetch(req('/auth/google'),e,ctx);
 assert.match(await locked.text(),/identity has not been configured/i);
 const dry={...e,GOOGLE_CLIENT_ID:'test-only',GOOGLE_CLIENT_SECRET:'test-only',GOOGLE_ADMIN_SUB:'test-only'};
 const gated=await prod.fetch(req('/api/reports',{method:'POST'}),dry,ctx);
 assert.equal(gated.status,503);
 assert.match(await gated.text(),/intake is not enabled/i);
});
