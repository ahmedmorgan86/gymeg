/**
 * Visits and invoices may only leave the live workspace when they can no longer
 * change a balance, a quota, an open visit or a gate decision. These checks pin
 * the selection rules, the round trip back, and the report counts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveCandidates,
  invoiceOutstanding,
  mergeRecords,
  splitRecords,
  visitIsClosed,
} from '../app/lib/record-archive.ts';

const state = (over = {}) => ({
  visits: [],
  invoices: [],
  payments: [],
  members: [],
  classes: [],
  ...over,
});

const visit = (id, day, extra = {}) => ({ id, member: 'm1', day, at: day + 'T09:00:00.000Z', branch: 'main', ...extra });
const invoice = (id, due, extra = {}) => ({ id, member: 'm1', branch: 'main', title: 't', total: 1000, due, voided: false, allocations: [], ...extra });

test('a closed visit older than the cutoff is selected; an open one never is', () => {
  const s = state({
    visits: [
      visit('v-old-closed', '2023-01-10', { leftAt: '2023-01-10T10:00:00.000Z' }),
      visit('v-old-open', '2023-01-11'),
      visit('v-old-session-open', '2023-01-12', { sessions: [{ at: '2023-01-12T09:00:00.000Z', leftAt: '' }] }),
      visit('v-recent-closed', '2026-11-01', { leftAt: '2026-11-01T10:00:00.000Z' }),
    ],
  });
  const { ids } = archiveCandidates(s, 'visits', '2025-01-01', '2026-12-10');
  assert.deepEqual(ids, ['v-old-closed']);
});

test('a visit inside a membership period that is still running stays live', () => {
  const s = state({
    members: [{ id: 'm1', membershipPeriods: [{ id: 'p1', start: '2022-12-01', end: '2027-01-01', visits: null }] }],
    visits: [visit('v-inside', '2023-02-01', { leftAt: '2023-02-01T10:00:00.000Z' })],
  });
  const { ids } = archiveCandidates(s, 'visits', '2025-01-01', '2026-12-10');
  assert.deepEqual(ids, []);
});

test('an invoice with money still owed is never selected, and a settled one is', () => {
  const s = state({
    payments: [
      { id: 'pay-live', member: 'm1', minor: 1000, day: '2023-01-01', method: 'cash', voided: false, branch: 'main' },
      { id: 'pay-voided', member: 'm1', minor: 1000, day: '2023-01-01', method: 'cash', voided: true, branch: 'main' },
    ],
    invoices: [
      invoice('i-settled', '2023-01-05', { allocations: [{ payment: 'pay-live', minor: 1000 }] }),
      invoice('i-unpaid', '2023-01-06'),
      invoice('i-partial', '2023-01-07', { allocations: [{ payment: 'pay-live', minor: 400 }] }),
      invoice('i-voided', '2023-01-08', { voided: true }),
      invoice('i-paid-by-voided-payment', '2023-01-09', { allocations: [{ payment: 'pay-voided', minor: 1000 }] }),
      invoice('i-recent', '2026-11-01'),
    ],
  });
  const { ids } = archiveCandidates(s, 'invoices', '2025-01-01', '2026-12-10');
  assert.deepEqual(ids, ['i-settled', 'i-voided']);
  assert.equal(invoiceOutstanding(s.invoices[0], (id) => id === 'pay-live'), 0);
  assert.equal(invoiceOutstanding(s.invoices[4], (id) => id === 'pay-live'), 1000);
});

test('an invoice behind a class charge stays live, so cancelling the class can still void it', () => {
  const s = state({
    payments: [{ id: 'pay-live', member: 'm1', minor: 1000, day: '2023-01-01', method: 'cash', voided: false, branch: 'main' }],
    classes: [{ id: 'c1', charges: [{ member: 'm1', invoice: 'i-class' }] }],
    invoices: [invoice('i-class', '2023-01-05', { allocations: [{ payment: 'pay-live', minor: 1000 }] })],
  });
  const { ids } = archiveCandidates(s, 'invoices', '2025-01-01', '2026-12-10');
  assert.deepEqual(ids, []);
});

test('the split keeps order and the merge puts rows back in day order without duplicates', () => {
  const rows = [visit('a', '2023-01-01'), visit('b', '2023-02-01'), visit('c', '2023-03-01')];
  const { keep, moved } = splitRecords(rows, ['b']);
  assert.deepEqual(keep.map((r) => r.id), ['a', 'c']);
  assert.deepEqual(moved.map((r) => r.id), ['b']);
  const merged = mergeRecords(keep, moved, (r) => r.day);
  assert.deepEqual(merged.map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(mergeRecords(merged, moved, (r) => r.day).map((r) => r.id), ['a', 'b', 'c']);
});

test('the limit caps what one run moves and the report says how much was held back', () => {
  const visits = Array.from({ length: 12 }, (_, i) => visit('v' + i, '2023-01-' + String(i + 1).padStart(2, '0'), { leftAt: '2023-01-01T10:00:00.000Z' }));
  const s = state({ visits });
  const { ids, heldBack } = archiveCandidates(s, 'visits', '2025-01-01', '2026-12-10', 5);
  assert.equal(ids.length, 5);
  assert.deepEqual(ids, ['v0', 'v1', 'v2', 'v3', 'v4']);
  assert.equal(heldBack, 7);
});

test('a cutoff that is not a plain date is refused instead of moving the wrong rows', () => {
  assert.throws(() => archiveCandidates(state(), 'visits', '2025-1-1', '2026-12-10'), /YYYY-MM-DD/);
  assert.throws(() => archiveCandidates(state(), 'invoices', '2025-01-01', 'today'), /YYYY-MM-DD/);
});

test('visitIsClosed is about exits, not about age', () => {
  assert.equal(visitIsClosed({ id: 'x', member: 'm', day: '2023-01-01', at: '', branch: 'main' }), false);
  assert.equal(visitIsClosed({ id: 'x', member: 'm', day: '2023-01-01', at: '', branch: 'main', leftAt: '2023-01-01T10:00:00Z' }), true);
  assert.equal(
    visitIsClosed({ id: 'x', member: 'm', day: '2023-01-01', at: '', branch: 'main', sessions: [{ at: 'a', leftAt: 'b' }] }),
    true
  );
});
