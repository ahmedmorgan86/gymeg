import {test} from 'node:test';import assert from 'node:assert/strict';
import {smsConnection,submitSms} from '../app/lib/sms-provider.ts';
const c={provider:'sendpulse',owner:'club-a',branch:'main',clientId:'a'.repeat(32),clientSecret:'b'.repeat(32),from:'GymEG'};
test('SendPulse connection is bound to tenant/branch, validated, and Twilio rows without provider still parse',()=>{
 assert.equal(smsConnection('club-a','main',JSON.stringify([c])).route,'international');
 assert.throws(()=>smsConnection('club-b','main',JSON.stringify([c])));
 assert.throws(()=>smsConnection('club-a','main',JSON.stringify([{...c,from:'Gym EG long name'}])));
 assert.throws(()=>smsConnection('club-a','main',JSON.stringify([{...c,extra:1}])));
 const tw={owner:'club-a',branch:'main',account:'AC'+'a'.repeat(32),token:'synthetic-token-123',from:'GymOS'};
 assert.equal(smsConnection('club-a','main',JSON.stringify([tw])).provider,'twilio');
});
test('SendPulse submit: token then one send to the fixed host, phone without +, one recipient only',async()=>{
 const seen=[];
 const r=await submitSms(smsConnection('club-a','main',JSON.stringify([c])),'+201000000000','تجربة',async(url,o)=>{
  const u=new URL(url);seen.push(u.host+u.pathname);assert.equal(o.redirect,'error');
  if(u.pathname==='/oauth/access_token'){assert.equal(JSON.parse(o.body).grant_type,'client_credentials');return Response.json({access_token:'tok-12345678'});}
  assert.equal(o.headers.Authorization,'Bearer tok-12345678');const b=JSON.parse(o.body);
  assert.deepEqual(b.phones,['201000000000']);assert.equal(b.sender,'GymEG');assert.deepEqual(b.route,{EG:'international'});assert.equal(b.emulate,false);
  return Response.json({result:true,campaign_id:503422,counters:{exceptions:0,sends:1}});
 });
 assert.deepEqual(seen,['api.sendpulse.com/oauth/access_token','api.sendpulse.com/sms/send']);
 assert.equal(r.status,'submitted');assert.equal(r.providerId,'sp-503422');
});
test('SendPulse failures: rejected token, rejected send, and an unconfirmed send never read as submitted',async()=>{
 await assert.rejects(submitSms(c,'+201000000000','x',async()=>new Response('',{status:401})),/providerRejected/);
 const tok=u=>new URL(u).pathname==='/oauth/access_token';
 await assert.rejects(submitSms(c,'+201000000000','x',async u=>tok(u)?Response.json({access_token:'tok-12345678'}):new Response('',{status:500})),/providerRejected/);
 await assert.rejects(submitSms(c,'+201000000000','x',async u=>tok(u)?Response.json({access_token:'tok-12345678'}):Response.json({result:true,campaign_id:1,counters:{sends:0,exceptions:1}})),/providerUnknown/);
 await assert.rejects(submitSms(c,'0100','x',async()=>Response.json({})),/invalid/);
});
