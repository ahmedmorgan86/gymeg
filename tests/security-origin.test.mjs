import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sameOrigin,requestClientIp} from '../app/lib/request-origin.ts';

test('Origin checks never trust forwarded host/proto headers',()=>{
 const previous=process.env.GYMEG_TRUSTED_ORIGINS;
 try{
  delete process.env.GYMEG_TRUSTED_ORIGINS;
  const request=new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'https://evil.test','x-forwarded-host':'gym.example','x-forwarded-proto':'https','host':'gym.example'}});
  assert.equal(sameOrigin(request),false,'spoofed forwarded headers must not satisfy CSRF');
  assert.equal(sameOrigin(new Request('https://gym.example/api/workspace',{method:'POST'})),false,'missing Origin is rejected');
  assert.equal(sameOrigin(new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'null'}})),false);
  assert.equal(sameOrigin(new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'https://gym.example'}})),true);
  process.env.GYMEG_TRUSTED_ORIGINS='https://app.example, https://admin.example';
  assert.equal(sameOrigin(new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'https://app.example'}})),true);
  assert.equal(sameOrigin(new Request('https://gym.example/api/workspace',{method:'POST',headers:{origin:'https://app.example.evil.test'}})),false);
 }finally{if(previous===undefined)delete process.env.GYMEG_TRUSTED_ORIGINS;else process.env.GYMEG_TRUSTED_ORIGINS=previous;}
});

test('Rate-limit client IP ignores rotatable headers unless proxy trust is explicitly enabled',()=>{
 const previous=process.env.GYMEG_TRUST_PROXY_IP;
 try{
  delete process.env.GYMEG_TRUST_PROXY_IP;
  const headers={'x-vercel-forwarded-for':'1.2.3.4','x-forwarded-for':'5.6.7.8'};
  assert.equal(requestClientIp(new Request('https://gym.example/api/member-session',{headers})),'unknown');
  process.env.GYMEG_TRUST_PROXY_IP='1';
  // x-vercel-forwarded-for is client-settable on this deployment and is no longer read at all;
  // the last x-forwarded-for hop is the only entry a proxy appended. Both expectations here used
  // to assert the opposite, which is the defect this change closes.
  assert.equal(requestClientIp(new Request('https://gym.example/api/member-session',{headers})),'5.6.7.8');
  assert.equal(requestClientIp(new Request('https://gym.example/api/member-session',{headers:{'x-forwarded-for':'9.9.9.9, 8.8.8.8'}})),'8.8.8.8');
  assert.equal(requestClientIp(new Request('https://gym.example/api/member-session',{headers:{'cf-connecting-ip':'7.7.7.7','x-forwarded-for':'9.9.9.9, 8.8.8.8'}})),'7.7.7.7');
  assert.equal(requestClientIp(new Request('https://gym.example/api/member-session',{headers:{'x-forwarded-for':'not-an-ip<script>'}})),'unknown');
 }finally{if(previous===undefined)delete process.env.GYMEG_TRUST_PROXY_IP;else process.env.GYMEG_TRUST_PROXY_IP=previous;}
});

test('A proxied deployment accepts the operator site URL in apex and www form',()=>{
 const previous={origins:process.env.GYMEG_TRUSTED_ORIGINS,site:process.env.NEXT_PUBLIC_SITE_URL};
 try{
  delete process.env.GYMEG_TRUSTED_ORIGINS;
  process.env.NEXT_PUBLIC_SITE_URL='https://gymeg.com';
  const internal='http://0.0.0.0:3000/api/workspace';
  const post=(origin)=>new Request(internal,{method:'POST',headers:{origin}});
  assert.equal(sameOrigin(post('https://gymeg.com')),true,'apex matches the configured site');
  assert.equal(sameOrigin(post('https://www.gymeg.com')),true,'www form of the configured site');
  assert.equal(sameOrigin(post('https://gymeg.com.evil.test')),false,'a lookalike host is not the site');
  assert.equal(sameOrigin(post('http://gymeg.com')),false,'the insecure scheme is not accepted');
  process.env.GYMEG_TRUSTED_ORIGINS='http://plain.example';
  assert.equal(sameOrigin(post('http://plain.example')),false,'allowlist entries must be HTTPS');
 }finally{
  if(previous.origins===undefined)delete process.env.GYMEG_TRUSTED_ORIGINS;else process.env.GYMEG_TRUSTED_ORIGINS=previous.origins;
  if(previous.site===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=previous.site;
 }
});
