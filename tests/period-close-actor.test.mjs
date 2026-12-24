import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// The closed period is an audit line. It used to record "system" because the operation never
// carried an actor and the book fell back to a literal, so the club could not tell who closed
// the month. It now records the actor applyOperation was given, like every other book write.

test('a closed period records the person who closed it',()=>{
  let s=emptyState();
  const at='2026-12-22T10:00:00Z';
  s=applyOperation(s,{type:'book.period.close',branch:s.branches[0].id,from:'2026-11-01',to:'2026-11-30',note:'November handed over'},at,'QA manager',randomUUID);
  assert.equal(s.financeBook.periods.length,1);
  assert.equal(s.financeBook.periods[0].actor,'QA manager','not "system"');
});
