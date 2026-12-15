import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {__resetWakeWarning,resolveWorkerWakeUrl,wakeWppWorker} from '../app/lib/wppconnect.ts';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');

test('the wake URL is the explicit variable when it is set',()=>{
  assert.equal(resolveWorkerWakeUrl({GYMEG_WORKER_WAKE_URL:'http://worker.example:3100/wake',GYMEG_API_BASE_URL:'https://gymeg.com'}),'http://worker.example:3100/wake');
  assert.equal(resolveWorkerWakeUrl({GYMEG_WORKER_WAKE_URL:'  http://worker.example:3100/wake  '}),'http://worker.example:3100/wake');
});

test('without the explicit variable the URL is our own origin relay, never the worker port',()=>{
  assert.equal(resolveWorkerWakeUrl({GYMEG_API_BASE_URL:'https://gymeg.com'}),'https://gymeg.com/api/whatsapp/worker/wake');
  assert.equal(resolveWorkerWakeUrl({GYMEG_API_BASE_URL:'https://gymeg.com/'}),'https://gymeg.com/api/whatsapp/worker/wake');
  assert.equal(resolveWorkerWakeUrl({GYMEG_API_BASE_URL:'http://203.0.113.7:3200'}),'http://203.0.113.7:3200/api/whatsapp/worker/wake');
});

test('the relay forwards over the private network, not to a public address by default',()=>{
  const source=read('../app/api/whatsapp/worker/wake/route.ts');
  assert.match(source,/GYMEG_WORKER_INTERNAL_URL/);
  assert.match(source,/http:\/\/127\.0\.0\.1:3100/,'the default is loopback');
  // The relay is itself behind the shared secret, so nobody else can make the worker poll.
  assert.match(source,/verifyWorkerRequest\(request, raw\)/);
  assert.match(source,/signWorkerPayload\(ts, body, secret\)/);
  assert.doesNotMatch(source,/console\.log/,'the relay never logs the payload');
});

test('an unusable configuration resolves to null rather than to a guess',()=>{
  assert.equal(resolveWorkerWakeUrl({}),null);
  assert.equal(resolveWorkerWakeUrl({GYMEG_API_BASE_URL:'not a url'}),null);
  assert.equal(resolveWorkerWakeUrl({GYMEG_API_BASE_URL:'ftp://gymeg.com'}),null);
});

test('a missing wake URL warns once instead of failing silently',()=>{
  const warnings=[];
  const original=console.warn;
  console.warn=(...args)=>warnings.push(args.join(' '));
  const savedUrl=process.env.GYMEG_WORKER_WAKE_URL;
  const savedBase=process.env.GYMEG_API_BASE_URL;
  const savedSecret=process.env.GYMEG_WPP_WORKER_SECRET;
  try{
    delete process.env.GYMEG_WORKER_WAKE_URL;
    delete process.env.GYMEG_API_BASE_URL;
    process.env.GYMEG_WPP_WORKER_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    __resetWakeWarning();
    wakeWppWorker('autoReply');
    wakeWppWorker('autoReply');
    wakeWppWorker('autoReply');
    assert.equal(warnings.length,1,'one warning per process, not one per message');
    assert.match(warnings[0],/GYMEG_WORKER_WAKE_URL/);
    assert.match(warnings[0],/next poll/);
  }finally{
    console.warn=original;
    if(savedUrl===undefined)delete process.env.GYMEG_WORKER_WAKE_URL;else process.env.GYMEG_WORKER_WAKE_URL=savedUrl;
    if(savedBase===undefined)delete process.env.GYMEG_API_BASE_URL;else process.env.GYMEG_API_BASE_URL=savedBase;
    if(savedSecret===undefined)delete process.env.GYMEG_WPP_WORKER_SECRET;else process.env.GYMEG_WPP_WORKER_SECRET=savedSecret;
    __resetWakeWarning();
  }
});

test('a missing secret is its own warning, so the cause is never ambiguous',()=>{
  const warnings=[];
  const original=console.warn;
  console.warn=(...args)=>warnings.push(args.join(' '));
  const savedSecret=process.env.GYMEG_WPP_WORKER_SECRET;
  const savedUrl=process.env.GYMEG_WORKER_WAKE_URL;
  try{
    process.env.GYMEG_WORKER_WAKE_URL='http://worker.example:3100/wake';
    delete process.env.GYMEG_WPP_WORKER_SECRET;
    __resetWakeWarning();
    wakeWppWorker('autoReply');
    assert.equal(warnings.length,1);
    assert.match(warnings[0],/GYMEG_WPP_WORKER_SECRET/);
  }finally{
    console.warn=original;
    if(savedSecret===undefined)delete process.env.GYMEG_WPP_WORKER_SECRET;else process.env.GYMEG_WPP_WORKER_SECRET=savedSecret;
    if(savedUrl===undefined)delete process.env.GYMEG_WORKER_WAKE_URL;else process.env.GYMEG_WORKER_WAKE_URL=savedUrl;
    __resetWakeWarning();
  }
});

test('the variable is documented where a deployment looks for it',()=>{
  assert.match(read('../.env.example'),/GYMEG_WORKER_WAKE_URL=/);
  const docs=read('../docs/WPPCONNECT_DEPLOYMENT_AR.md');
  assert.match(docs,/GYMEG_WORKER_WAKE_URL/);
  assert.match(docs,/3100/);
});
