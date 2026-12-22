import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {validateBackup} from '../app/lib/backup.ts';

// A club closes November and reports on it. Before this, the only lock was the daily cash close: an
// expense dated 15 November could be added on 22 December and the November report would quietly
// change. A closed period now refuses writes dated inside it - and only those.
const now='2026-12-22T09:00:00Z';
const op=(s,type,data={},at=now)=>applyOperation(s,{type,branch:'main',...data},at,'Synthetic owner',randomUUID);
const expense=(day)=>({category:'rent',title:'Synthetic rent',minor:500000,method:'cash',day});
test('a closed month refuses a write that would change it, and accepts business after it',()=>{
  let s=emptyState();
  s=op(s,'book.expense.add',expense('2026-11-15'),'2026-11-15T09:00:00Z');
  const expenseId=s.financeBook.expenses[0].id;
  assert.equal(s.financeBook.expenses[0].day,'2026-11-15','the expense belongs to November');
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30',note:'November reported'});
  assert.equal(s.financeBook.periods.length,1);
  const before=JSON.stringify(s);
  // A void inside a closed month names the reason: the screen shows the closed-month sentence
  // instead of "This transition is no longer available. Refresh.", which sent the club round a
  // refresh-and-retry loop. An open shift and an overlap stay 'transition' (lines below).
  assert.throws(()=>op(s,'book.expense.void',{id:expenseId,reason:'wrong amount'}),/period_closed/,'voiding an expense from a closed month is refused');
  assert.equal(JSON.stringify(s),before,'and nothing changed');
  s=op(s,'book.expense.add',expense('2026-12-22'));
  assert.equal(s.financeBook.expenses.length,2,'December is still open');
});
test('a period cannot close over an open shift, overlap another, or run into the future',()=>{
  let s=emptyState();
  assert.throws(()=>op(s,'book.period.close',{from:'2026-12-01',to:'2027-01-31'}),/dates/,'a period may not close the future');
  s=op(s,'book.shift.open',{opening:0});
  assert.throws(()=>op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30'}),/transition/,'an open shift blocks the close');
  s=op(s,'book.shift.close',{id:s.financeBook.shifts[0].id,actual:0});
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30'});
  assert.throws(()=>op(s,'book.period.close',{from:'2026-11-15',to:'2026-12-15'}),/transition/,'periods may not overlap');
});
test('the backup validator refuses overlapping periods',()=>{
  let s=emptyState();
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30'});
  const forged=structuredClone(s);
  forged.financeBook.periods.push({...s.financeBook.periods[0],id:'dup',from:'2026-11-10',to:'2026-12-10'});
  assert.throws(()=>validateBackup(forged),/period overlap/);
});
