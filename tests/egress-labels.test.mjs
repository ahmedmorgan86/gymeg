import {test} from 'node:test';
import assert from 'node:assert/strict';
import {egressRoute,triggerOf,buildOf,clientFacts,EGRESS_ROUTES} from '../app/lib/egress-labels.ts';
import {EgressAccumulator} from '../app/lib/egress-counter.ts';

// The meter's job is to answer "which route moved the bytes, and what woke it" without letting a
// club invent labels or letting a guess stand in for a fact.
const req=(headers)=>headers?{headers:{get:(n)=>headers[n.toLowerCase()]??null}}:null;

test('a known route keeps its name and anything else is captured, never dropped',()=>{
  for(const route of EGRESS_ROUTES)assert.equal(egressRoute(route),route);
  assert.equal(egressRoute('something-new','/api/member-portal?member=x'),'other:member-portal');
  assert.equal(egressRoute('something-new',null),'other:unknown');
  assert.ok(egressRoute('x','/api/'+'a'.repeat(200)).length<=70);
});

test('the trigger is only ever what the client said',()=>{
  assert.equal(triggerOf('timer'),'timer');
  assert.equal(triggerOf('USER'),'user');
  assert.equal(triggerOf('maybe'),'unknown');
  assert.equal(triggerOf(null),'unknown');
});

test('the build is short enough to group by and never invented',()=>{
  assert.equal(buildOf('32a0cc2a551c6a24bf60d537559c98b288f7d914'),'32a0cc2a551c');
  assert.equal(buildOf('not-a-build'),'unknown');
  assert.equal(buildOf(''),'unknown');
  assert.equal(buildOf(null),'unknown');
});

test('both facts come off the request headers, and a missing request is tolerated',()=>{
  assert.deepEqual(clientFacts(req({'x-gymos-build':'abc1234def','x-gymos-poll':'timer'})),{build:'abc1234def',trigger:'timer'});
  assert.deepEqual(clientFacts(req({})),{build:'unknown',trigger:'unknown'});
  assert.deepEqual(clientFacts(null),{build:'unknown',trigger:'unknown'});
});

test('a timer and a person in the same minute stay separate rows',()=>{
  const acc=new EgressAccumulator();
  const now=Date.parse('2026-12-15T09:00:30Z');
  acc.add('club','member-portal:full',1000,now,{build:'abc1234',trigger:'timer'});
  acc.add('club','member-portal:full',1000,now,{build:'abc1234',trigger:'timer'});
  acc.add('club','member-portal:full',2000,now,{build:'abc1234',trigger:'user'});
  const rows=acc.take(Date.parse('2026-12-15T09:01:05Z'));
  assert.equal(rows.length,2);
  const timer=rows.find(r=>r.trigger==='timer');
  assert.equal(timer.requests,2);
  assert.equal(timer.bytes,2000);
  assert.equal(rows.find(r=>r.trigger==='user').bytes,2000);
  assert.equal(timer.build,'abc1234');
});
