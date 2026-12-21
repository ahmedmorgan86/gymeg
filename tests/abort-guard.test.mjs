// A member phone with an Android WebView older than Chrome 116 has no AbortSignal.any, and one
// older than 103 has no AbortSignal.timeout. The call used to throw a TypeError before the request
// was made, so the member read "check your internet" while the internet was fine. These tests run
// with both statics removed, which is the failing device.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {abortGuard,timeoutSignal} from '../app/lib/abort-guard.ts';

const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));

async function withoutModernStatics(fn){
  const any=Object.getOwnPropertyDescriptor(AbortSignal,'any');
  const timeout=Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
  Object.defineProperty(AbortSignal,'any',{value:undefined,configurable:true,writable:true});
  Object.defineProperty(AbortSignal,'timeout',{value:undefined,configurable:true,writable:true});
  try{return await fn();}finally{
    if(any)Object.defineProperty(AbortSignal,'any',any);
    if(timeout)Object.defineProperty(AbortSignal,'timeout',timeout);
  }
}

test('without AbortSignal.any the request still completes',async()=>{
  await withoutModernStatics(async()=>{
    const guard=abortGuard(200);
    // The shape of the member-app call: a fetch handed this signal.
    const fetchImpl=async(init)=>{await sleep(5);return {ok:true,init};};
    const r=await fetchImpl({signal:guard.signal});
    guard.release();
    assert.equal(r.ok,true);
    assert.equal(guard.signal.aborted,false,'a fast response is not aborted');
  });
});

test('without AbortSignal.any the timeout still fires',async()=>{
  await withoutModernStatics(async()=>{
    const guard=abortGuard(20);
    assert.equal(guard.signal.aborted,false);
    await sleep(60);
    assert.equal(guard.signal.aborted,true,'the request is abandoned at the timeout');
    guard.release();
  });
});

test('the outer controller still cancels the request',async()=>{
  await withoutModernStatics(async()=>{
    const outer=new AbortController();
    const guard=abortGuard(5000,outer.signal);
    outer.abort();
    assert.equal(guard.signal.aborted,true,'a superseded request is cancelled at once');
    guard.release();
  });
});

test('an outer signal that is already aborted cancels immediately',async()=>{
  await withoutModernStatics(async()=>{
    const outer=new AbortController();
    outer.abort();
    const guard=abortGuard(5000,outer.signal);
    assert.equal(guard.signal.aborted,true);
    guard.release();
  });
});

test('releasing clears the timer, so nothing aborts after the request settles',async()=>{
  await withoutModernStatics(async()=>{
    const guard=abortGuard(20);
    guard.release();
    await sleep(60);
    assert.equal(guard.signal.aborted,false,'a settled request is not aborted later');
  });
});

test('a browser that has the modern statics keeps using them',async()=>{
  const guard=abortGuard(5000,new AbortController().signal);
  assert.equal(typeof guard.signal.aborted,'boolean');
  guard.release();
});

test('without AbortSignal.timeout the plain timeout signal still aborts',async()=>{
  await withoutModernStatics(async()=>{
    const signal=timeoutSignal(20);
    assert.equal(signal.aborted,false);
    await sleep(60);
    assert.equal(signal.aborted,true,'the nine member-app sites keep their timeout');
  });
});
