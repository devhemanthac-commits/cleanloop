import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createProfileFlow} from './public/profile-flow.js';
test('first setup becomes a saved summary and stays a summary on reload',()=>{
 const flow=createProfileFlow(),newUser={name:'',city:''};
 assert.equal(flow.read(newUser).mode,'wizard');
 assert.equal(flow.read(newUser).step,0);
 assert.equal(flow.next('   '),false);
 assert.equal(flow.next(' Hemanth '),true);
 assert.equal(flow.read(newUser).step,1);
 const profile=flow.payload(' Mysuru ');
 flow.reset();
 assert.deepEqual(flow.read(profile),{mode:'summary',name:'Hemanth',city:'Mysuru'});
 assert.equal(createProfileFlow().read(profile).mode,'summary');
});
test('only Edit opens existing details, Back preserves an entered city, Cancel restores saved data',()=>{
 const flow=createProfileFlow(),user={name:'Hemanth',city:'Mysuru'};
 assert.equal(flow.read(user).mode,'summary');flow.edit(user);
 assert.equal(flow.read(user).name,'Hemanth');
 flow.next('HK');flow.back('Bengaluru');
 assert.equal(flow.read(user).city,'Bengaluru');
 assert.equal(flow.read(user).step,0);
 flow.reset();
 assert.deepEqual(flow.read(user),{mode:'summary',name:'Hemanth',city:'Mysuru'});
});
