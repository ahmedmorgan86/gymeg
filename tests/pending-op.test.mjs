// A queued operation must keep its requestId across a reload. The server dedupes on user+requestId,
// so a new id on retry is a genuine second write: a cash payment queued offline, retried after a
// reload, was two payments.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPendingOp,writePendingOp,requestIdFor,rebasePendingOp} from '../app/lib/pending-op.ts';

function store(){
  const map=new Map();
  return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),_map:map};
}

test('a queued operation keeps its id through a reload',()=>{
  const s=store();
  const op={json:'{"type":"payment.add","minor":20000}',id:'req-1',revision:7};
  writePendingOp(s,'owner-a',op);
  // A reload is a fresh read of the same storage.
  const restored=readPendingOp(s,'owner-a');
  assert.deepEqual(restored,op);
  // The retry of that same operation reuses the id rather than minting one.
  assert.equal(requestIdFor(restored,op.json,()=> 'req-NEW'),'req-1');
});

test('a different operation gets a new id, and a finished one leaves nothing behind',()=>{
  const s=store();
  writePendingOp(s,'owner-a',{json:'{"type":"payment.add"}',id:'req-1',revision:7});
  const restored=readPendingOp(s,'owner-a');
  assert.equal(requestIdFor(restored,'{"type":"payment.add","minor":50000}',()=> 'req-2'),'req-2','a different operation is a different write');
  // After a successful send the entry is cleared, so nothing can resurrect with the old id.
  writePendingOp(s,'owner-a',null);
  assert.equal(readPendingOp(s,'owner-a'),null);
  assert.equal(requestIdFor(readPendingOp(s,'owner-a'),'{"type":"payment.add"}',()=> 'req-3'),'req-3');
});

test('one club never reuses another club\'s queued id',()=>{
  const s=store();
  writePendingOp(s,'owner-a',{json:'{"type":"payment.add"}',id:'req-a',revision:1});
  assert.equal(readPendingOp(s,'owner-b'),null);
  assert.equal(requestIdFor(readPendingOp(s,'owner-b'),'{"type":"payment.add"}',()=> 'req-b'),'req-b');
});

test('a damaged entry is ignored rather than trusted',()=>{
  const s=store();
  s.setItem('gymos.pending-op:owner-a','not json');
  assert.equal(readPendingOp(s,'owner-a'),null);
  s.setItem('gymos.pending-op:owner-a',JSON.stringify({json:'{}',id:42,revision:1}));
  assert.equal(readPendingOp(s,'owner-a'),null,'an id that is not a string is not an id');
  s.setItem('gymos.pending-op:owner-a',JSON.stringify({json:'{}',id:'x',revision:'7'}));
  assert.equal(readPendingOp(s,'owner-a'),null,'a revision that is not an integer is not a revision');
});

test('a conflict retried against a newer revision keeps the id it started with',()=>{
  const s=store();
  const op={json:'{"type":"payment.add","minor":20000}',id:'req-1',revision:7};
  writePendingOp(s,'owner-a',op);
  // The server answered 409 conflict: it applied nothing. The retry is the same write, re-stamped
  // for the newer revision, so it must carry the same id - a fresh id here is a second payment.
  const rebased=rebasePendingOp(readPendingOp(s,'owner-a'),9);
  assert.equal(rebased.id,'req-1');
  assert.equal(rebased.json,op.json);
  assert.equal(rebased.revision,9);
  writePendingOp(s,'owner-a',rebased);
  assert.equal(requestIdFor(readPendingOp(s,'owner-a'),op.json,()=> 'req-NEW'),'req-1','the retry after a conflict reuses the id');
});
