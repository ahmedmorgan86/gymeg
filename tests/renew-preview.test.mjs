import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation,addDays} from '../app/lib/domain.ts';
import {planAssignStart} from '../app/lib/extensions.ts';
import {membershipPeriods} from '../app/lib/membership-periods.ts';
const run=(s,data)=>applyOperation(s,{branch:'main',...data},'2026-12-18T10:00:00Z','QA',randomUUID);
// The renewal screen previews the dates before the save. This is the same arithmetic the
// preview uses, so if the save ever moves the dates, this fails and the preview cannot quietly
// promise a term the club does not get.
function preview(member,plan,requested,startMode){
  const start=startMode==='replaceCurrent'?requested:planAssignStart(membershipPeriods(member),requested);
  return {start,end:addDays(start,plan.days-1)};
}
test('the previewed term is the term the save stores',()=>{
  let s=run(emptyState(),{type:'plan.save',name:'Monthly',days:30,visits:null,minor:50000});
  const plan=s.plans[0];
  s=run(s,{type:'member.save',name:'Synthetic member',joined:'2026-12-18',expires:'2026-12-18',awaitingSubscription:true});
  const member=s.members[0];
  const p=preview(member,plan,'2026-12-18','scheduled');
  s=run(s,{type:'plan.assign',id:member.id,plan:plan.id,start:'2026-12-18',due:'2026-12-18',paid:0,method:'cash',startMode:'scheduled',confirmReplace:false});
  const stored=s.members[0].membershipPeriods.at(-1);
  assert.equal(stored.start,p.start);
  assert.equal(stored.end,p.end);
});
test('a member with a booked future term starts after it, and the end follows the plan length',()=>{
  let s=run(emptyState(),{type:'plan.save',name:'Monthly',days:30,visits:null,minor:50000});
  const plan=s.plans[0];
  s=run(s,{type:'member.save',name:'Synthetic member',joined:'2026-12-18',expires:'2026-12-18',awaitingSubscription:true});
  const member=s.members[0];
  s=run(s,{type:'plan.assign',id:member.id,plan:plan.id,start:'2026-12-18',due:'2026-12-18',paid:0,method:'cash',startMode:'scheduled',confirmReplace:false});
  const first=s.members[0].membershipPeriods.at(-1);
  const p=preview(s.members[0],plan,'2026-12-20','scheduled');
  assert.equal(p.start,addDays(first.end,1),'the new term starts the day after the booked one');
  assert.equal(p.end,addDays(p.start,plan.days-1));
  s=run(s,{type:'plan.assign',id:member.id,plan:plan.id,start:'2026-12-20',due:'2026-12-20',paid:0,method:'cash',startMode:'scheduled',confirmReplace:false});
  const stored=s.members[0].membershipPeriods.at(-1);
  assert.equal(stored.start,p.start);
  assert.equal(stored.end,p.end);
});
