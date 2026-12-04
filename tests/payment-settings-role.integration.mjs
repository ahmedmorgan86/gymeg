import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {POST} from '../app/api/workspace/route.ts';import {packet} from '../app/lib/workspace-packet.ts';import {emptyState} from '../app/lib/domain.ts';
function club(name,role){const state=emptyState();globalThis.__qaSpace={state,revision:0};globalThis.__qaContext={role,branches:null,owner:'qa-'+name,tenantId:'qa-'+name,license:null,user:{userId:'u-'+role,displayName:role}};return globalThis.__qaSpace;}
function use(space,role,name){globalThis.__qaSpace=space;globalThis.__qaContext={role,branches:null,owner:'qa-'+name,tenantId:'qa-'+name,license:null,user:{userId:'u-'+role,displayName:role}};}
const req=op=>new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'https://gym.example','Content-Type':'application/json','X-GymOS-Tenant':'qa-'+(globalThis.__qaContext.tenantId||'').slice(3)},body:JSON.stringify({operation:{branch:'main',...op},requestId:randomUUID(),revision:globalThis.__qaSpace.revision})});
async function post(spaces,key,role,op){use(spaces[key],role,key);const r=await POST(req(op));spaces[key]=globalThis.__qaSpace;return r;}
const save=(ipa,wallet)=>({type:'payment.gateway.save',enabled:true,provider:'instapay',instapayAddress:ipa,walletNumber:wallet});
test('Only the club owner saves or reads payment details; each club keeps its own',async()=>{
  const sp={a:club('a','owner'),b:club('b','owner')};
  let r=await post(sp,'a','owner',save('club-a@instapay','01011111111'));console.log('owner A save',r.status);assert.equal(r.status,200);
  r=await post(sp,'b','owner',save('club-b@instapay','01022222222'));assert.equal(r.status,200);
  const view=(key,role)=>{use(sp[key],role,key);return packet({state:sp[key].state,revision:sp[key].revision},globalThis.__qaContext).state.settings.paymentGateway;};
  let g=view('a','owner');console.log('owner A sees',JSON.stringify({ipa:g.instapayAddress,wallet:g.walletNumber}));
  assert.equal(g.instapayAddress,'club-a@instapay');assert.equal(g.walletNumber,'01011111111');
  for(const role of ['manager','reception']){
    r=await post(sp,'a',role,save('evil@instapay','01099999999'));const body=await r.text();console.log(role+' save',r.status,body.slice(0,120));
    assert.equal(r.status,403);assert.equal(view('a','owner').instapayAddress,'club-a@instapay');
    assert.equal(view('a',role),undefined,role+' must not receive payment details');
  }
  g=view('b','owner');console.log('club B still',JSON.stringify({ipa:g.instapayAddress,wallet:g.walletNumber}));
  assert.equal(g.instapayAddress,'club-b@instapay');assert.equal(g.walletNumber,'01022222222');
  r=await post(sp,'a','owner',save('club-a@instapay','not-a-number'));console.log('invalid wallet',r.status);assert.equal(r.status,400);
});
test('Platform payment details: only the platform account may save them',async()=>{
  const {commercialWork,CommercialError}=await import('../app/lib/commercial.ts');
  const client={query:async()=>{throw new Error('must not reach the database')}};
  for(const who of ['club owner','club manager']){
    let err;try{await commercialWork(client,false,{userId:'u',displayName:who,email:'x@example.com'},{action:'settings',instapayAddress:'evil@instapay',walletNumber:'01099999999',company:'x',revision:0});}catch(e){err=e;}
    console.log('platform settings save as '+who,err&&err.status,err&&err.code);assert.equal(err?.status,403);
  }
});
