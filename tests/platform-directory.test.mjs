import {test} from 'node:test';import assert from 'node:assert/strict';import {appendPlatformClubs} from '../app/lib/platform-directory.ts';
test('Non-platform accounts never query the cross-tenant directory',async()=>{const owned=[{id:'a',name:'Owned',role:'manager'}];assert.equal(await appendPlatformClubs({query(){throw Error('Unauthorized directory query');}},false,owned),owned);});
test('Platform directory includes trial and paid clubs without ownership, customer details or mutation',async()=>{const owned=[{id:'a',name:'Owned',role:'owner'}],queries=[];const result=await appendPlatformClubs({async query(sql){queries.push(sql);return{rows:[{id:'a',name:'Owned'},{id:'b',name:'Trial',mode:'trial',status:'active',private:'secret'},{id:'c',name:'Paid',mode:'annual',status:'pending'}]};}},true,owned);assert.equal(result.length,3);assert.equal(result[0],owned[0]);assert.equal(result[1].role,'platform-observer');assert.equal(result[1].license.mode,'trial');assert.equal(result[2].role,'platform-observer');assert.equal(result[1].private,undefined);assert.equal(result[1].members,undefined);assert.equal(owned.length,1);assert.equal(queries.length,1);assert.match(queries[0],/^SELECT /);assert.doesNotMatch(queries[0],/LIMIT|INSERT|UPDATE|DELETE/);});
test('Verified owner directory offers direct platform-owner access to every unowned club',async()=>{const result=await appendPlatformClubs({async query(){return{rows:[{id:'future',name:'Future club',mode:'trial',status:'active'}]};}},true,[],true);assert.equal(result[0].role,'platform-owner');assert.equal(result[0].members,undefined);});
test('Directory never marks an env-unbound account as a platform owner',async()=>{
  const {PLATFORM_OWNER_ACCOUNT_ID,ownerComplimentary}=await import('../app/lib/platform-owner-license.ts');
  const previous=process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID;
  try{
    process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID=PLATFORM_OWNER_ACCOUNT_ID;
    assert.equal(ownerComplimentary(true,PLATFORM_OWNER_ACCOUNT_ID),true);
    process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID='not-a-uuid';
    assert.equal(ownerComplimentary(true,PLATFORM_OWNER_ACCOUNT_ID),false);
    const result=await appendPlatformClubs({async query(){return{rows:[{id:'other',name:'Customer club',mode:'trial',status:'active'}]};}},true,[],ownerComplimentary(true,PLATFORM_OWNER_ACCOUNT_ID));
    assert.equal(result[0].role,'platform-observer');
  }finally{if(previous===undefined)delete process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID;else process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID=previous;}
});
