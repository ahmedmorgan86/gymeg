import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
const now='2026-12-06T10:00:00Z',op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'QA',randomUUID);

// A member four days from expiry gets a proposed renewal suggestion. Archiving that member
// used to leave the suggestion row standing and still naming him: syncPulse only cancels a row
// once evaluatePulse stops producing its id, and that only happens on the next pulse.evaluate.
test('archiving a member cancels the renewal suggestion that was already proposed for him',()=>{
 let s=op(emptyState(),'member.save',{name:'PIN Proof 2134',joined:'2026-11-01',expires:'2026-12-10'});
 const id=s.members[0].id;
 s=op(s,'pulse.evaluate');
 const row=s.pulse.find(p=>p.member===id&&p.rule==='renewal');
 assert.ok(row,'a member expiring in four days must get a renewal suggestion');
 assert.equal(row.status,'proposed');
 s=op(s,'member.archive',{id});
 assert.equal(s.pulse.find(p=>p.id===row.id).status,'cancelled','the suggestion must not outlive the member it names');
 assert.equal(s.pulse.filter(p=>p.member===id&&p.status==='proposed').length,0);
});

// The same guard on the evaluation path, for a row an older build already left behind.
test('the next evaluation also clears a proposed row left standing for an archived member',()=>{
 let s=op(emptyState(),'member.save',{name:'PIN Proof 2134',joined:'2026-11-01',expires:'2026-12-10'});
 const id=s.members[0].id;
 s=op(s,'pulse.evaluate');
 const row=s.pulse.find(p=>p.member===id&&p.rule==='renewal');
 assert.equal(row.status,'proposed');
 s={...s,members:s.members.map(m=>m.id===id?{...m,archived:true}:m)};
 s=op(s,'pulse.evaluate');
 assert.equal(s.pulse.find(p=>p.id===row.id).status,'cancelled');
});

test('an archived member is never re-proposed, and every row that named him ends cancelled',()=>{
 let s=op(emptyState(),'member.save',{name:'PIN Proof 2134',joined:'2026-11-01',expires:'2026-12-10'});
 const id=s.members[0].id;
 s=op(s,'pulse.evaluate');
 const rows=s.pulse.filter(p=>p.member===id).length;
 assert.ok(rows>0);
 s=op(s,'member.archive',{id});
 s=op(s,'pulse.evaluate');
 assert.equal(s.pulse.filter(p=>p.member===id).length,rows,'no new row may be added for an archived member');
 assert.ok(s.pulse.filter(p=>p.member===id).every(p=>p.status==='cancelled'));
});
