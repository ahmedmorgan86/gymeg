import {test} from 'node:test';import assert from 'node:assert/strict';
import {smsConnection,submitSms} from '../app/lib/sms-provider.ts';
const c={provider:'smsgate',owner:'club-a',branch:'main',username:'club_user',password:'s3cretpass'};
const conn=()=>smsConnection('club-a','main',JSON.stringify([c]));
test('SMSGate connection is validated and tenant/branch bound',()=>{
 assert.equal(conn().provider,'smsgate');
 assert.throws(()=>smsConnection('club-b','main',JSON.stringify([c])));
 assert.throws(()=>smsConnection('club-a','main',JSON.stringify([{...c,password:'a b c d e f'}])));
 assert.throws(()=>smsConnection('club-a','main',JSON.stringify([{...c,url:'http://evil.example'}])));
});
test('SMSGate submit goes only to the fixed cloud host with Basic auth, one recipient',async()=>{
 const r=await submitSms(conn(),'+201000000000','تجربة',async(url,o)=>{
  const u=new URL(url);assert.equal(u.origin+u.pathname,'https://api.sms-gate.app/3rdparty/v1/messages');assert.equal(o.redirect,'error');
  assert.equal(o.headers.Authorization,'Basic '+Buffer.from('club_user:s3cretpass').toString('base64'));
  const b=JSON.parse(o.body);assert.deepEqual(b.phoneNumbers,['+201000000000']);assert.equal(b.textMessage.text,'تجربة');
  return Response.json({id:'msg_abc123456',state:'Pending'},{status:202});
 });
 assert.equal(r.status,'submitted');assert.equal(r.providerId,'sg-msg_abc123456');
});
test('SMSGate rejection or a reply without an id never reads as submitted',async()=>{
 await assert.rejects(submitSms(conn(),'+201000000000','x',async()=>new Response('',{status:401})),/providerRejected/);
 await assert.rejects(submitSms(conn(),'+201000000000','x',async()=>Response.json({state:'Pending'})),/providerUnknown/);
});

test('Twilio rows without a provider still parse, and removed providers are rejected',()=>{
 const tw={owner:'club-a',branch:'main',account:'AC'+'a'.repeat(32),token:'synthetic-token-123',from:'GymOS'};
 assert.equal(smsConnection('club-a','main',JSON.stringify([tw])).provider,'twilio');
 assert.throws(()=>smsConnection('club-a','main',JSON.stringify([{provider:'removed',owner:'club-a',branch:'main'}])));
});
