import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/lib/firebase-messaging.ts',import.meta.url),'utf8');
const body=name=>{const start=source.indexOf('export async function '+name);assert.ok(start>=0,name+' exists');const next=source.indexOf('\nexport ',start+10);return source.slice(start,next<0?undefined:next);};
test('support alerts read only support-app tokens, never Manager or Members club tokens',()=>{
 for(const name of ['sendSupportFcm','sendSupportQueueFcm']){
  const text=body(name);
  assert.match(text,name==='sendSupportFcm'?/gymos\.support_fcm_subscriptions/:/sendSupportFcm\(/,name+' only reaches support tokens');
  assert.doesNotMatch(text,/gymos\.fcm_subscriptions/,name+' must not read club staff or member tokens');
 }
 const club=body('sendCommunityFcm');
 assert.doesNotMatch(club,/support_fcm_subscriptions/,'club alerts must not read support tokens');
});
test('support tokens are only stored for requests from the Support app',()=>{
 const route=readFileSync(new URL('../app/api/fcm-subscriptions/route.ts',import.meta.url),'utf8');
 assert.match(route,/GymEGSupportAndroid/);
 assert.equal((route.match(/!supportApp\)return reply\(\{ok:true,registered:false,ignored:'app'\}\)/g)??[]).length,2);
});
