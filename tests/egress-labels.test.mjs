import {test} from 'node:test';
import assert from 'node:assert/strict';
import {egressRoute,triggerOf,buildOf,clientFacts,EGRESS_ROUTES} from '../app/lib/egress-labels.ts';
import {EgressAccumulator,topLabels,LABEL_LIMIT} from '../app/lib/egress-counter.ts';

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

// Bytes alone say a packet was 398 KB; they cannot say which collection was inside it. The row now
// carries the labels that made up the bytes, so the next report names the collection instead of
// guessing at it - and stays bounded so one row cannot grow with every statement a route runs.
test('the labels kept are the ones that carried the bytes',()=>{
  const labels=topLabels([{label:'entities:visits',bytes:120000},{label:'entities:members',bytes:4000},{label:'states',bytes:900},{label:'entities:visits',bytes:60000}]);
  assert.deepEqual(Object.keys(labels),['entities:visits','entities:members','states']);
  assert.equal(labels['entities:visits'],180000);
});

test('a label list is bounded and junk in it does not throw',()=>{
  const many=Array.from({length:20},(_,i)=>({label:`l${i}`,bytes:(20-i)*10}));
  const labels=topLabels(many);
  assert.equal(Object.keys(labels).length,LABEL_LIMIT);
  assert.equal(labels['l0'],200);
  assert.equal(labels['l19'],undefined);
  assert.deepEqual(topLabels(undefined),{});
  assert.deepEqual(topLabels([null,{label:'',bytes:5},{label:'states',bytes:-3}]),{states:0});
});

test('two requests in the same minute sum their labels rather than overwrite them',()=>{
  const acc=new EgressAccumulator();
  const now=Date.parse('2026-12-15T09:00:30Z');
  acc.add('club','workspace:full',1000,now,{build:'abc1234',trigger:'timer'},{'entities:visits':800,states:200});
  acc.add('club','workspace:full',1000,now,{build:'abc1234',trigger:'timer'},{'entities:visits':500,'entities:members':500});
  const [row]=acc.take(Date.parse('2026-12-15T09:01:05Z'));
  assert.equal(row.requests,2);
  assert.equal(row.labels['entities:visits'],1300);
  assert.equal(row.labels.states,200);
  assert.equal(row.labels['entities:members'],500);
});
