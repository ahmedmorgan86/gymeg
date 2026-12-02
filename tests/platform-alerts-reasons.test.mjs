import {test} from 'node:test';
import assert from 'node:assert/strict';

// Reason-mapping coverage for the web (non-Android) path of
// requestNotificationPermission: each failure stage must surface its own safe
// reason token, and no success shape may carry one.
const {requestNotificationPermission}=await import('../app/lib/platform-alerts.ts');

const okJson=body=>({ok:true,status:200,json:async()=>body});
const subscriptionJson={endpoint:'https://push.example/x',keys:{p256dh:'k',auth:'a'}};

function setup({swRegister,configFetch,subscribe,postFetch}){
  globalThis.window={Notification:{permission:'granted'},PushManager:function(){}};
  globalThis.Notification=globalThis.window.Notification;
  Object.defineProperty(globalThis,'location',{value:{pathname:'/clubs'},configurable:true,writable:true});
  Object.defineProperty(globalThis,'navigator',{value:{serviceWorker:{register:swRegister??(async()=>({pushManager:{getSubscription:async()=>null,subscribe:subscribe??(async()=>({toJSON:()=>subscriptionJson}))}}))}},configurable:true,writable:true});
  globalThis.fetch=async(url,options)=>{
    if(options?.method==='POST'){
      if(postFetch)return postFetch(url,options);
      return okJson({ok:true,subscribed:true});
    }
    if(configFetch)return configFetch(url);
    return okJson({configured:true,publicKey:'BP__'+'_'.repeat(83)});
  };
}

test('service worker registration failure maps to sw-register',async()=>{
  setup({swRegister:async()=>{throw new Error('denied');}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'sw-register');assert.equal(r.configured,true);
});

test('config fetch network failure maps to config-fetch',async()=>{
  setup({configFetch:async()=>{throw new Error('offline');}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'config-fetch');
});

test('config not ok keeps configured:false without a reason',async()=>{
  setup({configFetch:async()=>({ok:false,status:500,json:async()=>({})})});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.configured,false);assert.equal(r.reason,undefined);
});

test('push subscribe plain Error maps to unknown (allowlist rejects arbitrary names)',async()=>{
  setup({subscribe:async()=>{throw new Error('push service error');}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'push-subscribe-sub-unknown-sub0-keyna-swother-permg');
});

test('push subscribe InvalidStateError maps through allowlist with state fields',async()=>{
  const err=new Error('stale key');err.name='InvalidStateError';
  setup({subscribe:async()=>{throw err;}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'push-subscribe-sub-invalidstate-sub0-keyna-swother-permg');
});

test('push subscribe AbortError means the device has no push service: no error reason',async()=>{
  const err=new Error('aborted');err.name='AbortError';
  setup({subscribe:async()=>{throw err;}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,undefined);assert.equal(r.pushUnavailable,true);assert.equal(r.granted,true);
});

test('arbitrary exception name never leaks (allowlist, not sanitization)',async()=>{
  const err=new Error('secret');err.name='Weird Name https://endpoint.example/token';
  setup({subscribe:async()=>{throw err;}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'push-subscribe-sub-unknown-sub0-keyna-swother-permg');
});

test('push subscribe non-object throw falls back to unknown',async()=>{
  setup({subscribe:async()=>{throw 'boom';}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'push-subscribe-sub-unknown-sub0-keyna-swother-permg');
});

test('getSubscription failure maps to get stage',async()=>{
  const err=new Error('x');err.name='AbortError';
  setup({swRegister:async()=>({active:{},pushManager:{getSubscription:async()=>{throw err;},subscribe:async()=>({toJSON:()=>subscriptionJson})}})});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'push-subscribe-get-abort-sub0-keyna-swact-permg');
});

test('POST network/timeout failure maps to post-network',async()=>{
  setup({postFetch:async()=>{throw new Error('timeout');}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'post-network');
});

test('POST http error maps to http-status',async()=>{
  setup({postFetch:async()=>({ok:false,status:401,json:async()=>({error:'auth'})})});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'http-401');
});

test('POST 403 licenseReadOnly keeps licenseBlocked with http reason',async()=>{
  setup({postFetch:async()=>({ok:false,status:403,json:async()=>({error:'licenseReadOnly'})})});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.reason,'http-403');assert.equal(r.licenseBlocked,true);
});

test('POST 503 keeps configured:false without a reason',async()=>{
  setup({postFetch:async()=>({ok:false,status:503,json:async()=>({error:'pushNotConfigured'})})});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,false);assert.equal(r.configured,false);assert.equal(r.reason,undefined);
});

test('success carries no reason',async()=>{
  setup({});
  const r=await requestNotificationPermission('main');
  assert.equal(r.remote,true);assert.equal(r.reason,undefined);
});

test('browser without Notification/serviceWorker/PushManager is marked unsupported',async()=>{
  globalThis.window={};
  Object.defineProperty(globalThis,'navigator',{value:{},configurable:true,writable:true});
  const r=await requestNotificationPermission('main');
  assert.equal(r.unsupported,true);assert.equal(r.granted,false);assert.equal(r.prompted,false);
});

test('granted-permission failure paths never claim unsupported',async()=>{
  setup({subscribe:async()=>{throw new Error('x');}});
  const r=await requestNotificationPermission('main');
  assert.equal(r.unsupported,undefined);
});

test('Android does not claim enrollment when server sending is disabled',async()=>{
 setup({});
 Object.defineProperty(navigator,'userAgent',{value:'GymEGManagerAndroid',configurable:true});
 const calls=[];
 globalThis.fetch=async url=>{
  calls.push(url);
  return url==='/__native_notifications_permission__'?okJson({granted:true}):okJson({configured:true,sendingConfigured:false});
 };
 const result=await requestNotificationPermission('main');
 assert.equal(result.granted,true);
 assert.equal(result.remote,false);
 assert.equal(result.configured,false);
 assert.deepEqual(calls,['/__native_notifications_permission__','/api/fcm-subscriptions']);
});

test('a subscription made under an older VAPID key is dropped and re-created with the current key',async()=>{
  let unsubscribed=false,subscribedWith=null;
  const oldKey=new Uint8Array(65).fill(7).buffer;
  const existing={options:{applicationServerKey:oldKey},unsubscribe:async()=>{unsubscribed=true;return true;},toJSON:()=>subscriptionJson};
  setup({swRegister:async()=>({pushManager:{getSubscription:async()=>existing,subscribe:async opts=>{subscribedWith=opts.applicationServerKey;return {toJSON:()=>subscriptionJson};}}})});
  const r=await requestNotificationPermission('main');
  assert.equal(unsubscribed,true);
  assert.ok(subscribedWith&&subscribedWith.length===65);
  assert.equal(r.remote,true);
});

test('a subscription made under the current VAPID key is kept',async()=>{
  let unsubscribed=false,subscribed=false;
  const key=Uint8Array.from(Buffer.from('BP__'+'_'.repeat(83),'base64url'));
  const existing={options:{applicationServerKey:key.buffer.slice(key.byteOffset,key.byteOffset+key.byteLength)},unsubscribe:async()=>{unsubscribed=true;return true;},toJSON:()=>subscriptionJson};
  setup({swRegister:async()=>({pushManager:{getSubscription:async()=>existing,subscribe:async()=>{subscribed=true;return {toJSON:()=>subscriptionJson};}}})});
  const r=await requestNotificationPermission('main');
  assert.equal(unsubscribed,false);assert.equal(subscribed,false);assert.equal(r.remote,true);
});
