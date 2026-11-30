import {test} from 'node:test';import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
const {sealSecret,openSecret,smsAad,secretsKey,credentialsSchema,usernameHint,branchSchema}=await import('../app/lib/sms-secrets.ts');
const {verifySmsGate}=await import('../app/lib/sms-gate-verify.ts');
const key=randomBytes(32);
test('seal/open roundtrip, bound to club, branch and field',()=>{
  const a=smsAad('tenant:a','main','password'),sealed=sealSecret('Pa55word!',key,a);
  assert.ok(sealed.startsWith('v1.'));assert.ok(!sealed.includes('Pa55word'));assert.equal(openSecret(sealed,key,a),'Pa55word!');
  assert.notEqual(sealSecret('Pa55word!',key,a),sealed,'fresh IV each time');
  for(const other of [smsAad('tenant:b','main','password'),smsAad('tenant:a','other','password'),smsAad('tenant:a','main','username')])assert.throws(()=>openSecret(sealed,key,other));
  assert.throws(()=>openSecret(sealed,randomBytes(32),a));assert.throws(()=>openSecret(sealed.slice(0,-3)+'AAA',key,a));
});
test('key must be exactly 32 bytes of base64',()=>{
  assert.equal(secretsKey(undefined),null);assert.equal(secretsKey(''),null);assert.equal(secretsKey(randomBytes(16).toString('base64')),null);
  assert.equal(secretsKey(key.toString('base64')).length,32);
});
test('credential and branch validation',()=>{
  assert.ok(credentialsSchema.safeParse({username:'abc123',password:'secret1'}).success);
  for(const bad of [{username:'ab',password:'secret1'},{username:'abc',password:'short'},{username:'a b c',password:'secret1'},{username:'abc',password:'has space1'},{username:'abc',password:'secret1',extra:1}])assert.equal(credentialsSchema.safeParse(bad).success,false);
  assert.ok(branchSchema.safeParse('main').success);assert.equal(branchSchema.safeParse('a/b').success,false);assert.equal(branchSchema.safeParse('').success,false);
  assert.equal(usernameHint('abcdef'),'ab***(6)');
});
test('gateway check maps responses without leaking credentials',async()=>{
  const seen=[];const mk=(status,body)=>async(url,init)=>{seen.push({url,auth:init.headers.Authorization});return new Response(JSON.stringify(body),{status});};
  assert.equal(await verifySmsGate('user01','pass123',mk(200,[{id:'x'}])),'ok');
  assert.equal(await verifySmsGate('user01','pass123',mk(200,[])),'noDevice');
  assert.equal(await verifySmsGate('user01','pass123',mk(401,{})),'badCredentials');
  assert.equal(await verifySmsGate('user01','pass123',mk(500,{})),'unreachable');
  assert.equal(await verifySmsGate('user01','pass123',async()=>{throw Error('net');}),'unreachable');
  assert.ok(seen.every(s=>s.url==='https://api.sms-gate.app/3rdparty/v1/devices'&&s.auth.startsWith('Basic ')));
});
