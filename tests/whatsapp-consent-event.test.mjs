import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
const run=(s,data,actor='QA')=>applyOperation(s,{branch:'main',...data},'2026-12-18T10:00:00Z',actor,randomUUID);
// A consent is only worth recording if the feed says who gave it. The member's own tap and a yes
// typed by staff must never read the same, so the line carries the actor and the member's name.
test('a consent and a refusal each leave one line in the feed, with who said it',()=>{
  let s=run(emptyState(),{type:'member.save',name:'Synthetic member',joined:'2026-12-18',expires:'2026-12-18',awaitingSubscription:true});
  const id=s.members[0].id;
  s=run(s,{type:'member.whatsapp.consent',id,enabled:true},'member');
  const given=s.events.filter(e=>e.kind==='member.whatsapp.consent.given');
  assert.equal(given.length,1);
  assert.equal(given[0].subject,id);
  assert.equal(given[0].actor,'member');
  assert.equal(given[0].detail,'Synthetic member');
  assert.equal(s.members[0].whatsapp.actor,'member');
  s=run(s,{type:'member.whatsapp.consent',id,enabled:false},'owner');
  const withdrawn=s.events.filter(e=>e.kind==='member.whatsapp.consent.withdrawn');
  assert.equal(withdrawn.length,1);
  assert.equal(withdrawn[0].actor,'owner');
  assert.equal(s.members[0].whatsapp.enabled,false);
  // applyOperation writes its own generic line for the operation; the specific line is what says
  // yes or no and who said it, and there is exactly one of those per decision.
  const specific=s.events.filter(e=>e.kind==='member.whatsapp.consent.given'||e.kind==='member.whatsapp.consent.withdrawn');
  assert.equal(specific.length,2,'one specific line per decision, no more');
});
