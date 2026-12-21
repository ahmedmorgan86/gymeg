import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {keptVisit} from '../app/lib/outage-keep.ts';
import {disputedTime} from '../app/lib/visit-reconcile.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const offline=read('app/use-offline.ts');
const workspace=read('app/workspace.tsx');

const now='2026-12-16T10:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'tester',randomUUID);
function fixture(){
  const s=op(emptyState(),'member.save',{name:'Test member',phone:'',joined:'2026-09-01',expires:'2027-11-01'});
  return s;
}
const kept=(s,extra)=>op(s,'visit.offline',{generation:s.generation??'v1',...extra});

// ---- A2.5: a kept visit that meets the day's visit is reconciled, not dropped -----------------

test('a visit with sessions takes the earlier queued time, and the club event carries both times and the offset', () => {
  let s=fixture();const id=s.members[0].id;
  s=op(s,'card.issue',{id});const code=s.members[0].card;
  s=op(s,'visit.scan',{code});            // recorded at 10:00
  s=op(s,'visit.exit',{id:s.visits[0].id});
  s=op(s,'visit.scan',{code});            // re-entered, so the visit has one closed session
  assert.equal(s.visits[0].sessions.length,1);
  const queuedAt='2026-12-16T09:00:00.000Z';
  const next=kept(s,{member:id,at:queuedAt,offsetMs:4200});
  assert.equal(next.visits.length,1,'one visit, never a second');
  assert.equal(next.visits[0].at,queuedAt,'the visit took the earlier queued time');
  assert.equal(next.visits[0].timeDisputed,undefined);
  const event=next.events.at(-1);
  assert.equal(event.kind,'visit.reconciled');
  assert.equal(event.subject,id);
  assert.match(event.detail,new RegExp(queuedAt),'the queued time is on the club record');
  assert.match(event.detail,/2026-12-16T10:00:00.000Z/,'the time it replaced is on the club record');
  assert.match(event.detail,/device offset 4200ms/,'the device clock offset is on the club record');
});

test('a session-less visit is never moved backwards: it is disputed and the stored time stands', () => {
  let s=fixture();const id=s.members[0].id;
  s=op(s,'card.issue',{id});const code=s.members[0].card;
  s=op(s,'visit.scan',{code});            // the re-scan after recovery, recorded at 10:00, no sessions
  const queuedAt='2026-12-16T09:00:00.000Z';
  const next=kept(s,{member:id,at:queuedAt,offsetMs:-3600000});
  assert.equal(next.visits.length,1);
  assert.equal(next.visits[0].at,'2026-12-16T10:00:00Z','the visit is not moved backwards automatically');
  assert.deepEqual(next.visits[0].timeDisputed,{queuedAt,standingAt:'2026-12-16T10:00:00Z',offsetMs:-3600000});
  const event=next.events.at(-1);
  assert.equal(event.kind,'visit.time.disputed');
  assert.match(event.detail,new RegExp(queuedAt));
  assert.match(event.detail,/2026-12-16T10:00:00.000Z/);
  assert.match(event.detail,/device offset -3600000ms/);
  assert.equal(next.visits.filter(v=>v.member===id&&v.day==='2026-12-16').length,1,'the member is still counted for that day');
});

test('the earlier time is applied only when it precedes the visit\u2019s earliest session', () => {
  const s=fixture();const id=s.members[0].id;
  s.visits.push({id:'v1',member:id,day:'2026-12-16',at:'2026-12-16T10:00:00.000Z',branch:'main',sessions:[{at:'2026-12-16T09:00:00.000Z',leftAt:'2026-12-16T09:30:00.000Z'}]});
  const next=kept(s,{member:id,at:'2026-12-16T09:30:00.000Z'});
  assert.equal(next.visits[0].at,'2026-12-16T10:00:00.000Z','a queued time after the earliest session does not move the visit');
  assert.equal(next.events.at(-1).kind,'visit.time.disputed');
});

test('a queued scan later than the recorded visit changes nothing and records no dispute', () => {
  const s=fixture();const id=s.members[0].id;
  s.visits.push({id:'v1',member:id,day:'2026-12-16',at:'2026-12-16T08:00:00.000Z',branch:'main'});
  const next=kept(s,{member:id,at:'2026-12-16T09:00:00.000Z'});
  assert.equal(next.visits[0].at,'2026-12-16T08:00:00.000Z','the stored time already stands and is earlier');
  assert.equal(next.visits[0].timeDisputed,undefined);
  assert.notEqual(next.events.at(-1).kind,'visit.time.disputed');
});

test('a kept scan resolves its member from the card and still reconciles', () => {
  let s=fixture();const id=s.members[0].id;
  s=op(s,'card.issue',{id});const code=s.members[0].card;
  s=op(s,'visit.scan',{code});
  const next=kept(s,{code,at:'2026-12-16T09:00:00.000Z'});
  assert.equal(next.visits[0].member,id);
  assert.equal(next.events.at(-1).kind,'visit.time.disputed','a card scan with no sessions is disputed like any other');
});

test('the kept operation carries the clock offset so the replay can record it', () => {
  const item=keptVisit({type:'visit.scan',branch:'b1',code:'ab-12',at:'2026-12-16T09:00:00.000Z',generation:'v1',offsetMs:4200},'id-1');
  assert.equal(item.operation.offsetMs,4200);
  assert.equal(keptVisit({type:'visit.scan',branch:'b1',code:'ab-12',at:'2026-12-16T09:00:00.000Z'},'id-2').operation.offsetMs,undefined);
});

// ---- The outcome is read back, and the item is kept only when a person still has to decide -----

test('the dispute is read back out of the packet the replay returned', () => {
  const disputed={queuedAt:'2026-12-16T09:00:00.000Z',standingAt:'2026-12-16T10:00:00.000Z',offsetMs:1000};
  const state={visits:[{id:'v1',member:'m1',day:'2026-12-16',at:'2026-12-16T10:00:00.000Z',branch:'main',timeDisputed:disputed}]};
  assert.deepEqual(disputedTime(state,{branch:'main',at:'2026-12-16T09:00:00.000Z',member:'m1'}),disputed);
  assert.equal(disputedTime(state,{branch:'main',at:'2026-12-16T09:00:00.000Z',member:'m2'}),null,'another member is not this item');
  assert.equal(disputedTime(state,{branch:'other',at:'2026-12-16T09:00:00.000Z'}),null);
  assert.equal(disputedTime({visits:[]},{branch:'main',at:'2026-12-16T09:00:00.000Z'}),null);
  assert.equal(disputedTime(null,{branch:'main',at:'2026-12-16T09:00:00.000Z'}),null);
});

test('a disputed item stays in the pending list with the standing time; only a settled one is removed', () => {
  assert.match(offline,/const disputed=response\.ok\?disputedTime\(result\.state,item\.operation\):null;/);
  assert.match(offline,/if\(disputed\)\{q=q\.map\(i=>i\.id===item\.id\?\{\.\.\.i,paused:true,error:'timeDisputed',standingAt:disputed\.standingAt\}:i\);/);
  assert.match(offline,/else\{q=q\.filter\(i=>i\.id!==item\.id\);/);
  const handler=offline.slice(offline.indexOf('const disputed=response.ok?'),offline.indexOf('if(response.ok){ref.current=result;'));
  assert.ok(handler.includes('saveQueue(p,q)'),'the outcome is saved before anything else happens');
  assert.ok(handler.indexOf('if(disputed)')<handler.indexOf('else{q=q.filter'),'a dispute is decided before anything is removed');
});

test('the pending row and the member\u2019s row both carry the standing time', () => {
  assert.match(workspace,/timeDisputed:t\("وقت مختلف — الزيارة مسجلة والوقت المعتمد هو اللي في الصف"/);
  assert.match(workspace,/item\.standingAt&&<b> · \{t\("الوقت المعتمد: ","Standing time: "\)\}\{String\(item\.standingAt\)\}<\/b>/);
  assert.match(workspace,/v\.timeDisputed&&<em className="visit-time-disputed" title=\{t\("المسح المسجل: ","Queued scan: "\)\+v\.timeDisputed\.queuedAt\}/);
  assert.match(workspace,/t\("الوقت مختلف","time differs"\)/);
});

test('the duplicate is no longer a silent success that drops the item', () => {
  assert.doesNotMatch(offline.slice(offline.indexOf('async function syncUnlocked'),offline.indexOf('async function review(')),/result\.error==='duplicateVisit'\)\{q=q\.filter/,'a duplicate no longer removes the item unconditionally');
});
