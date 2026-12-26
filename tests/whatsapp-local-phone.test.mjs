import {test} from 'node:test';import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyOperation,emptyState} from '../app/lib/domain.ts';
import {whatsappRule,dueMessages,dueMessagesReport,whatsappPhone} from '../app/lib/whatsapp.ts';

const now='2026-12-11T09:00:00.000Z';

// A club types the number the way its members write it: 010… locally, +2010… or
// 002010… from a form that asks for a country code. All three must reach the same
// digits-only international form, and a number that cannot be normalised must come
// back as null so the run can count it instead of dropping the member.
test('a local Egyptian number normalises the same as +20 and 00 forms',()=>{
  assert.equal(whatsappPhone('01000000001'),'201000000001');
  assert.equal(whatsappPhone('+201000000001'),'201000000001');
  assert.equal(whatsappPhone('00201000000001'),'201000000001');
  assert.equal(whatsappPhone('0100 000 0001'),'201000000001');
  assert.equal(whatsappPhone('010001'),null);
  assert.equal(whatsappPhone(''),null);
  assert.equal(whatsappPhone('not a phone'),null);
});

function club(phone,{consent=true}={}){
  let s=emptyState();
  s=applyOperation(s,{type:'member.save',branch:'main',name:'Presence Proof A',phone,joined:'2026-12-01',expires:'2027-01-05'},now,'admin',randomUUID);
  const member=s.members[0];
  if(consent)s=applyOperation(s,{branch:'main',type:'member.whatsapp.consent',id:member.id,enabled:true},now,'admin',randomUUID);
  return {state:s,member};
}

function renewalRule(){return whatsappRule.parse({id:randomUUID(),branch:'main',name:'Renewal 25',kind:'renewal',enabled:true,template:'renewal_reminder',language:'ar',offset:25,time:'00:00',parameters:['{name}'],createdAt:'2026-12-01T00:00:00.000Z'});}

test('a member stored with a local number is reachable',()=>{
  const {state}=club('01000000001');
  const plan=dueMessagesReport(state,renewalRule(),now);
  assert.equal(plan.jobs.length,1);
  assert.equal(plan.jobs[0].to,'201000000001');
  assert.equal(plan.skipped.length,0);
});

test('an unusable number is counted as skipped, not dropped silently',()=>{
  const {state}=club('03 1234567');
  const plan=dueMessagesReport(state,renewalRule(),now);
  assert.equal(plan.jobs.length,0);
  assert.deepEqual(plan.skipped.map(s=>s.reason),['phone']);
});

test('a member due but not opted in is counted with its own reason',()=>{
  const {state}=club('+201000000001',{consent:false});
  const plan=dueMessagesReport(state,renewalRule(),now);
  assert.equal(plan.jobs.length,0);
  assert.deepEqual(plan.skipped.map(s=>s.reason),['no-consent']);
  assert.equal(dueMessages(state,renewalRule(),now).length,0);
});
