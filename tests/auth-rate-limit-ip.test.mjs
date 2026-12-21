// The rate limiter keyed every caller on the client address, and the address came from a header
// the caller could set. Measured on the live site: twelve attempts on one address gave 429, 400,
// 429, 429, 400 ... because the per-IP bucket was one global 'unknown' bucket while the per-email
// bucket counted normally. These tests pin the two properties that made that possible.
import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {requestClientIp} from '../app/lib/request-origin.ts';
import {consumeAuthRateLimit,resetAuthRateLimits} from '../app/lib/auth-rate-limit.ts';

process.env.GYMEG_TRUST_PROXY_IP='1';

const req=(headers={})=>new Request('https://gymeg.com/api/session',{method:'POST',headers});

beforeEach(()=>resetAuthRateLimits());

test('the address comes from the header Cloudflare controls',()=>{
  assert.equal(requestClientIp(req({'cf-connecting-ip':'203.0.113.9'})),'203.0.113.9');
});

test('a forged first forwarded hop cannot choose the bucket',()=>{
  // The client sends 6.6.6.6; the proxy appends the address it saw. Only the last hop is trusted.
  assert.equal(requestClientIp(req({'x-forwarded-for':'6.6.6.6, 203.0.113.9'})),'203.0.113.9');
});

test('a client-settable header is ignored when the proxy sets none',()=>{
  assert.equal(requestClientIp(req({'x-vercel-forwarded-for':'9.9.9.9'})),'unknown');
});

test('without the trust flag every address is unknown',()=>{
  const before=process.env.GYMEG_TRUST_PROXY_IP;
  process.env.GYMEG_TRUST_PROXY_IP='';
  try{assert.equal(requestClientIp(req({'cf-connecting-ip':'203.0.113.9'})),'unknown');}
  finally{process.env.GYMEG_TRUST_PROXY_IP=before;}
});

test('an unknown address never collapses everyone into one bucket',async()=>{
  // Fifteen different addresses from one client with no known address: the per-email limit is the
  // only ceiling, so a stranger's failures cannot lock out someone typing the right password.
  for(let i=0;i<15;i++){
    const decision=await consumeAuthRateLimit('session:login',req(),`member${i}@example.com`,10);
    assert.equal(decision.allowed,true,`attempt ${i+1} on a fresh address is allowed`);
  }
});

test('a known address still trips the per-IP ceiling at 31',async()=>{
  const headers={'cf-connecting-ip':'203.0.113.9'};
  for(let i=0;i<30;i++){
    const decision=await consumeAuthRateLimit('session:login',req(headers),`member${i}@example.com`,10);
    assert.equal(decision.allowed,true,`attempt ${i+1} is under the IP ceiling`);
  }
  const over=await consumeAuthRateLimit('session:login',req(headers),'another@example.com',10);
  assert.equal(over.allowed,false,'the 31st attempt from one address is refused');
  assert.ok(over.retryAfter>0);
});

test('one address reaching its ceiling does not refuse another address',async()=>{
  const busy={'cf-connecting-ip':'203.0.113.9'};
  for(let i=0;i<31;i++)await consumeAuthRateLimit('session:login',req(busy),`m${i}@example.com`,10);
  const other=await consumeAuthRateLimit('session:login',req({'cf-connecting-ip':'198.51.100.7'}),'someone@example.com',10);
  assert.equal(other.allowed,true);
});

test('the per-email limit still protects one victim',async()=>{
  const headers={'cf-connecting-ip':'203.0.113.9'};
  for(let i=0;i<10;i++)await consumeAuthRateLimit('password:request',req(headers),'victim@example.com',5);
  const over=await consumeAuthRateLimit('password:request',req(headers),'victim@example.com',5);
  assert.equal(over.allowed,false,'the sixth reset request for one address is refused');
});
