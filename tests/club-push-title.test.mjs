import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
globalThis.__rows=[{name:'  نادي   النور  '}];globalThis.__sent=[];
registerHooks({
  resolve(s,c,n){if(s==='server-only')return{url:'data:text/javascript,',shortCircuit:true};try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
  load(url,ctx,next){
    if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:`export async function withScope(owner,fn){return fn({query:async()=>({rows:globalThis.__rows})});}`};
    if(url.endsWith('/app/lib/firestore-db.ts'))return{format:'module',shortCircuit:true,source:`export const isFirestorePersistence=()=>globalThis.__fs===true;`};
    if(url.endsWith('/app/lib/firebase-messaging.ts'))return{format:'module',shortCircuit:true,source:`export const firebaseMessagingConfigured=()=>true;export async function sendCommunityFcm(o,b,r,i,u,t,m){globalThis.__sent.push(m);return{configured:true,sent:1,failed:0};}`};
    if(url.endsWith('/app/lib/firestore-web-push.ts'))return{format:'module',shortCircuit:true,source:`export const eligibleWebPushSubscriptions=async()=>[];`};
    if(url.endsWith('/app/lib/push-crypto.ts'))return{format:'module',shortCircuit:true,source:`export const decryptPushSubscription=x=>x;export const pushEncryptionConfigured=()=>false;export const vapidPairMatches=()=>true;`};
    return next(url,ctx);
  }
});
const {clubPushTitle,sendCommunityPush}=await import('../app/lib/web-push.ts');
test('title is the club name, whitespace collapsed; GymEG when unnamed, unreadable or Firestore',async()=>{
  assert.equal(await clubPushTitle('o'),'نادي النور');
  globalThis.__rows=[{name:''}];assert.equal(await clubPushTitle('o'),'GymEG');
  globalThis.__rows=[];assert.equal(await clubPushTitle('o'),'GymEG');
  globalThis.__rows=[{name:'x'.repeat(200)}];assert.equal((await clubPushTitle('o')).length,60);
  globalThis.__fs=true;globalThis.__rows=[{name:'Club'}];assert.equal(await clubPushTitle('o'),'GymEG');globalThis.__fs=false;
});
test('club pushes use the club name; explicit non-default titles are kept; default body unchanged',async()=>{
  globalThis.__rows=[{name:'Club A'}];globalThis.__sent=[];
  await sendCommunityPush('o','b','staff',null,'/clubs','t');
  await sendCommunityPush('o','b','staff','u','/clubs','test',{title:'GymEG',body:'test body'});
  await sendCommunityPush('o','b','member','u','/member','t',{title:'Custom',body:'hello'});
  assert.deepEqual(globalThis.__sent,[{title:'Club A',body:'رسالة جديدة من Club A / New message from Club A'},{title:'Club A',body:'test body'},{title:'Custom',body:'hello'}]);
});
