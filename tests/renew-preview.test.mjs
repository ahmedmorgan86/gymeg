// The renewal preview must show the dates the save stores. The screen and the reducer both call
// planAssignStart, so this pins the three member states Ahmed named (ended, active, reserved future
// period) against the period that plan.assign actually writes (2026-12-17).
import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation,addDays} from '../app/lib/domain.ts';
import {planAssignStart} from '../app/lib/extensions.ts';
import {membershipPeriods} from '../app/lib/membership-periods.ts';
const now='2026-10-24T09:00:00Z',day='2026-10-24';
const op=(s,type,fields={},at=now)=>applyOperation(s,{branch:'main',type,...fields},at,'Preview QA',randomUUID);
const plan={id:'pl',name:'شهري',days:30,visits:null,minor:10000,branch:'main',archived:false};
function stateWith(periods){
  const s=emptyState();s.plans=[{...plan}];
  s.members=[{id:'m1',name:'عضو',phone:'01000000000',branch:'main',joined:'2026-08-01',expires:'2026-12-31',demo:false,
    awaitingSubscription:false,membershipPeriods:periods}];
  return s;
}
const preview=s=>planAssignStart(membershipPeriods(s.members[0]),day);
const save=s=>op(s,'plan.assign',{id:'m1',plan:'pl',start:day,due:day,paid:0,method:'cash'});
const last=s=>membershipPeriods(s.members[0]).at(-1);

test('an ended subscription: the preview date is the date that gets stored',()=>{
  const s=stateWith([{id:'p1',plan:'pl',start:'2026-08-01',end:'2026-08-30',quotaMode:'days',visits:null}]);
  const shown=preview(s);
  assert.equal(shown,day,'nothing reserved, so the requested date is the start');
  const after=save(s);
  assert.equal(last(after).start,shown);
  assert.equal(last(after).end,addDays(shown,29));
});

test('a running subscription: the preview starts after its last day and matches the stored period',()=>{
  const s=stateWith([{id:'p1',plan:'pl',start:'2026-10-01',end:'2026-10-30',quotaMode:'days',visits:null}]);
  const shown=preview(s);
  assert.equal(shown,'2026-10-31');
  const after=save(s);
  assert.equal(last(after).start,shown);
  assert.equal(last(after).end,'2026-11-29');
});

test('a reserved future period: the preview starts after the reservation, not on the requested date',()=>{
  const s=stateWith([
    {id:'p1',plan:'pl',start:'2026-10-01',end:'2026-10-30',quotaMode:'days',visits:null},
    {id:'p2',plan:'pl',start:'2026-10-31',end:'2026-11-29',quotaMode:'days',visits:null}]);
  const shown=preview(s);
  assert.notEqual(shown,day,'the requested date falls inside a reserved period, so the start moves');
  assert.equal(shown,'2026-11-30');
  const after=save(s);
  assert.equal(last(after).start,shown);
  assert.equal(last(after).end,'2026-12-29');
});
