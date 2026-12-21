import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation,evaluatePulse} from '../app/lib/domain.ts';
const now='2026-10-17T10:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'tester',randomUUID);
function fixture(){return op(emptyState(),'member.save',{name:'Test member',phone:'',joined:'2026-09-01',expires:'2026-11-01'});}
test('Card issuance, scan, daily duplicate rejection and source immutability',()=>{const s=fixture(),id=s.members[0].id;const card=op(s,'card.issue',{id});assert.equal(s.members[0].card,undefined);assert.match(card.members[0].card,/^GOS[A-F0-9]{24}$/);const checked=op(card,'visit.scan',{code:card.members[0].card.toLowerCase()});assert.equal(checked.visits[0].member,id);assert.throws(()=>op(checked,'visit.scan',{code:card.members[0].card}),/duplicateVisit/);assert.equal(card.visits.length,0);});
test('Reissue and revoke invalidate previous code',()=>{let s=fixture();const id=s.members[0].id;s=op(s,'card.issue',{id});const old=s.members[0].card;s=op(s,'card.issue',{id});assert.notEqual(s.members[0].card,old);assert.throws(()=>op(s,'visit.scan',{code:old}),/cardCancelled/);const latest=s.members[0].card;s=op(s,'card.revoke',{id});assert.throws(()=>op(s,'visit.scan',{code:latest}),/cardCancelled/);});
test('Cards cannot cross branch or account boundaries',()=>{let s=fixture();s=op(s,'card.issue',{id:s.members[0].id});const code=s.members[0].card;s.branches.push({id:'other',name:'Other'});assert.throws(()=>op(s,'visit.scan',{branch:'other',code}),/notFound/);assert.throws(()=>op(fixture(),'visit.scan',{code}),/notFound/);});
test('Inactive and archived members cannot check in',()=>{let s=fixture();s=op(s,'card.issue',{id:s.members[0].id});const code=s.members[0].card;s.members[0].expires='2026-10-16';assert.throws(()=>op(s,'visit.scan',{code}),/inactive/);s.members[0].expires='2026-11-01';s.members[0].archived=true;assert.throws(()=>op(s,'visit.scan',{code}),/inactive/);});
test('Pulse deterministic, approval required, stale evidence rejected',()=>{let s=fixture();assert.deepEqual(evaluatePulse(s,'2026-10-17','main'),evaluatePulse(s,'2026-10-17','main'));s=op(s,'pulse.evaluate');const id=s.pulse[0].id;assert.throws(()=>op(s,'pulse.complete',{id,reason:'Done'}),/approval/);s=op(s,'pulse.decide',{id,approved:true,reason:'Owner approved'});s=op(s,'visit.add',{id:s.members[0].id});assert.throws(()=>op(s,'pulse.complete',{id,reason:'Done'}),/stale/);});
test('Demo removal preserves real members and operational events',()=>{let s=op(fixture(),'demo.seed');assert.equal(s.members.length,9);s=op(s,'demo.clear');assert.equal(s.members.length,1);assert.equal(s.visits.length,0);assert.equal(s.payments.length,0);assert.equal(s.events.at(-1).kind,'demo.clear');});
test('Renewal payment is atomic on invalid amount',()=>{const s=fixture();assert.throws(()=>op(s,'member.renew',{id:s.members[0].id,expires:'2027-01-01',minor:-1,method:'cash'}),/amount/);assert.equal(s.members[0].expires,'2026-11-01');assert.equal(s.payments.length,0);});
test('Workspace never overwrites the saved language with the pre-hydration default',async()=>{const {readFileSync}=await import('node:fs');const src=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');assert.equal(/localStorage\.setItem\(["']gymos\.language["']/.test(src),false);});
test('Pulse owner alert counts only new real-member follow-ups once per week and writes nothing',async()=>{const {newPulseInsights}=await import('../app/lib/domain.ts');let s=fixture();const before=JSON.stringify(s);assert.equal(newPulseInsights(s,'2026-11-03','main').length,1);assert.equal(JSON.stringify(s),before);s=op(s,'pulse.evaluate');s.pulse.length=0;assert.equal(newPulseInsights(s,'2026-11-03','main').length,1);s.pulse.push({id:'x',member:s.members[0].id,rule:'expired',value:2,asOf:'2026-11-03',evidence:'2026-09-01',branch:'main',status:'proposed',note:''});assert.equal(newPulseInsights(s,'2026-11-04','main').length,0);assert.equal(newPulseInsights(s,'2026-11-12','main').length,1);s.members[0].demo=true;assert.equal(newPulseInsights(s,'2026-11-12','main').length,0);});

test('A kept visit replays by member id when the member has no card',()=>{
  let s=fixture();const id=s.members[0].id;
  assert.equal(s.members[0].card,undefined,'the fixture member has no card, so a code cannot be scanned');
  // The keep writes the member id because there is no code to write; refusing it would lose the check-in.
  s=op(s,'visit.offline',{member:id,at:'2026-10-17T09:30:00Z',generation:s.generation??'v1'});
  assert.equal(s.visits.filter(v=>v.member===id).length,1);
  assert.equal(s.visits.find(v=>v.member===id).day,'2026-10-17','the visit lands on the day of the scan, not the day of the replay');
});

test('A kept visit still replays by card code',()=>{
  let s=fixture();const id=s.members[0].id;s=op(s,'card.issue',{id});const code=s.members[0].card;
  s=op(s,'visit.offline',{code,at:'2026-10-17T09:30:00Z',generation:s.generation??'v1'});
  assert.equal(s.visits.filter(v=>v.member===id).length,1);
});

test('A kept visit for a member of another branch is refused, not silently recorded',()=>{
  let s=fixture();const id=s.members[0].id;s.branches.push({id:'other',name:'Other'});
  assert.throws(()=>op(s,'visit.offline',{member:id,branch:'other',at:'2026-10-17T09:30:00Z',generation:s.generation??'v1'}),/notFound/);
});

test('A discarded kept scan leaves a club event and no visit',()=>{
  let s=fixture();const id=s.members[0].id;const before=s.visits.length;
  s=op(s,'visit.discard',{member:id,at:'2026-10-17T09:30:00Z',reason:'scan 2026-10-17T09:30:00Z: wrong member'});
  assert.equal(s.visits.length,before,'a discard never creates or removes a visit');
  const event=s.events.at(-1);
  assert.equal(event.kind,'visit.discard');
  assert.equal(event.subject,id);
  assert.equal(event.actor,'tester','the actor is on the club record');
  assert.match(event.detail,/2026-10-17T09:30:00Z/,'the scan time is on the club record');
  assert.match(event.detail,/wrong member/,'the reason is on the club record');
});

test('A discard for a member outside the branch is refused',()=>{
  let s=fixture();const id=s.members[0].id;s.branches.push({id:'other',name:'Other'});
  assert.throws(()=>op(s,'visit.discard',{member:id,branch:'other',at:'2026-10-17T09:30:00Z'}),/notFound/);
});
