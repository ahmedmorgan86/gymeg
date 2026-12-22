import {test} from 'node:test';
import assert from 'node:assert/strict';
import {financeBookOperation, emptyFinanceBook} from '../app/lib/finance-book.ts';

// The book is stored as JSON and read back raw, so a key added after a club's book was
// created is simply absent. The close-month path read `b.periods.some(...)` with no
// fallback, so the first club to close a month got a TypeError and the route answered
// 503 {"error":"unavailable"}: the feature had never worked once (log 05:28:22Z,
// tenant rev=349, `periods` MISSING). These tests pin the whole class, not one key.

const closedShift = {id: 'sh1', branch: 'main', openedAt: '2026-12-22T05:00:00.000Z', actor: 'a', opening: 0, closedAt: '2026-12-22T05:20:00.000Z', closedBy: 'a', actual: 0, expected: 0, difference: 0, note: ''};
const state = (book) => ({financeBook: book, settings: {timezone: 'Africa/Cairo'}, cashClosures: []});

test('a book stored before periods existed closes a month', () => {
  const book = emptyFinanceBook();
  delete book.periods;
  book.shifts.push(closedShift);
  const s = state(book);
  financeBookOperation(s, {type: 'book.period.close', branch: 'main', from: '2026-11-01', to: '2026-11-30', note: 'november', actor: 'a'}, '2026-12-22', '2026-12-22T07:00:00.000Z', 'a', () => 'p1');
  assert.equal(s.financeBook.periods.length, 1, 'the period is recorded');
  assert.equal(s.financeBook.periods[0].from, '2026-11-01');
});

test('a book stored without shifts opens a shift', () => {
  const book = emptyFinanceBook();
  delete book.shifts;
  delete book.movements;
  const s = state(book);
  financeBookOperation(s, {type: 'book.shift.open', branch: 'main', opening: 1000}, '2026-12-22', '2026-12-22T07:00:00.000Z', 'a', () => 'sh9');
  assert.equal(s.financeBook.shifts.length, 1, 'the shift is recorded');
});

test('closing a shift that does not exist is a refusal, not a crash', () => {
  const book = emptyFinanceBook();
  delete book.shifts;
  const s = state(book);
  assert.throws(
    () => financeBookOperation(s, {type: 'book.shift.close', branch: 'main', id: 'nope', actual: 0}, '2026-12-22', '2026-12-22T07:00:00.000Z', 'a', () => 'x'),
    (e) => e?.constructor?.name === 'RuleError' && e.code === 'transition',
    'a missing shift is the refusal the screen already maps, never a TypeError'
  );
});
