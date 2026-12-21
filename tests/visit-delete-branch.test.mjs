import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// The defect found on gymeg.com: the member drawer lists a member's visits across the club while
// the console works in one branch at a time, and visit.delete looked the record up by id AND the
// console's branch. A visit recorded under another branch was listed, then refused with "This
// record is unavailable in the selected branch" - a dead end, with the record still on the books.
const now='2026-12-21T11:00:00Z';

function club(){
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'},{id:'second',name:'Second'}];
  s.members=[{id:'m1',branch:'second',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s.visits=[{id:'v1',member:'m1',branch:'second',day:'2026-12-18',at:'2026-12-18T03:30:00Z',leftAt:'2026-12-18T05:30:00Z',exitType:'auto'}];
  return s;
}

test('a visit recorded under another branch can still be deleted from the drawer',()=>{
  const next=applyOperation(club(),{type:'visit.delete',branch:'main',visit:'v1'},now,'owner',randomUUID);
  assert.equal(next.visits.length,0);
  const event=next.events[next.events.length-1];
  assert.equal(event.kind,'visit.deleted');
  assert.equal(event.subject,'m1');
  assert.match(event.detail??'',/Ahmed Morgan/);
});

test('the visit id is the whole target, and an unknown id still refuses',()=>{
  assert.throws(()=>applyOperation(club(),{type:'visit.delete',branch:'main',visit:'nope'},now,'owner',randomUUID),/notFound|unavailable|غير/i);
});

test('deleting one visit leaves the rest of the history alone',()=>{
  const s=club();
  s.visits.push({id:'v2',member:'m1',branch:'second',day:'2026-12-19',at:'2026-12-19T03:30:00Z'});
  const next=applyOperation(s,{type:'visit.delete',branch:'main',visit:'v2'},now,'owner',randomUUID);
  assert.deepEqual(next.visits.map(v=>v.id),['v1']);
});
