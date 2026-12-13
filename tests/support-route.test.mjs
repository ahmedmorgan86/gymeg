import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const module=(code)=>({url:`data:text/javascript,${encodeURIComponent(code)}`,shortCircuit:true});
registerHooks({
  resolve(specifier,context,next){
    if(specifier==='server-only')return module('export{}');
    // The routes import `after` from next/server; this test runs outside Next, so stand it in.
    if(specifier==='next/server')return module('export const after=()=>{};');
    if(specifier==='next/headers')return module(`export const cookies=async()=>({get:(n)=>globalThis.__gymegStore.map[n]?{value:globalThis.__gymegStore.map[n]}:undefined,set:(n,v)=>{globalThis.__gymegStore.map[n]=v;globalThis.__gymegCalls.push(['set',n]);},delete:(n)=>{delete globalThis.__gymegStore.map[n];globalThis.__gymegCalls.push(['delete',n]);}});`);
    if(specifier.endsWith('chatgpt-auth'))return module(`export const getChatGPTUser=async()=>({userId:'platform-admin',email:'admin@example.invalid',displayName:'QA',fullName:null});`);
    if(specifier.endsWith('lib/commercial'))return module(`export const commercialEnabled=()=>true;export const commercialDirectory=async()=>({});export const commercialAction=async(u,b)=>{globalThis.__gymegCalls.push(['action',b.action]);return{id:'club'};};export const commercialTransaction=async(u,work)=>work({},true);`);
    if(specifier.endsWith('lib/platform-support'))return module(`export const startSupport=async()=>({id:'club',supportToken:'token'});export const endSupport=async()=>({ended:true});`);
    if(specifier.endsWith('lib/firebase-messaging'))return module(`export const sendSupportFcm=async()=>{};`);
    if(specifier.endsWith('lib/licensing'))return module(`export class CommercialError extends Error{constructor(code,status){super(code);this.code=code;this.status=status??400;}};`);
    if(specifier.endsWith('lib/server-workspace'))return module(`export const reply=(data,status=200)=>Response.json(data,{status});export const sameOrigin=()=>true;`);
    if(specifier.endsWith('lib/firestore-db'))return module(`export const isFirestorePersistence=()=>false;`);
    try{return next(specifier,context);}
    catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);throw error;}
  },
});

const {POST}=await import('../app/api/commercial/route.ts');
function request(action,{support=false}={}){
  globalThis.__gymegStore={map:support?{'gymos-support':'token','gymos-space':'club'}:{}};
  globalThis.__gymegCalls=[];
  return new Request('https://gymeg.test/api/commercial',{method:'POST',headers:{'content-type':'application/json',origin:'https://gymeg.test'},body:JSON.stringify({action})});
}

test('Active support blocks commercial writes and selection before any dispatch',async()=>{
  for(const action of ['settings','club.delete','trial.start','select']){
    const response=await POST(request(action,{support:true}));
    assert.equal(response.status,403,action);
    assert.deepEqual(await response.json(),{error:'supportReadOnly'},action);
  }
  assert.deepEqual(globalThis.__gymegCalls,[],'no downstream action or cookie mutation');
});

test('Active support still allows support.stop and clears both cookies',async()=>{
  const response=await POST(request('support.stop',{support:true}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  assert.deepEqual(globalThis.__gymegCalls,[['delete','gymos-support'],['delete','gymos-space']]);
});

test('Ordinary sessions can still dispatch commercial actions',async()=>{
  const response=await POST(request('select'));
  assert.equal(response.status,200);
  assert.deepEqual(globalThis.__gymegCalls,[['action','select'],['delete','gymos-support'],['set','gymos-space']]);
});
