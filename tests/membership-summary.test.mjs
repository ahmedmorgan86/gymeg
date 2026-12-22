import {test} from 'node:test';
import assert from 'node:assert/strict';
import {membershipSummary} from '../app/lib/membership-periods.ts';

// One member, two terms: the one they are in ends 16/01/2027, the booked next one ends 17/03/2027.
// Before this summary the gym's card showed 16/01 and the member app and the renewal engine showed
// 17/03 for the same member - the same field read with two meanings on two surfaces.
const member = {
  id: 'm1', name: 'Audit Member One', branch: 'main', phone: '01000000077', joined: '2026-01-01',
  expires: '2027-03-17',
  membershipPeriods: [
    {id: 'p1', start: '2026-12-17', end: '2027-01-16'},
    {id: 'p2', start: '2027-01-17', end: '2027-03-17'},
  ],
};

test('the primary date is the term the member is in, and the booked term is named separately', () => {
  const s = membershipSummary(member, '2026-12-22');
  assert.equal(s.currentEnd, '2027-01-16');
  assert.equal(s.renewedTo, '2027-03-17');
});

test('days left counts to the term that decides entry today, not to the booked one', () => {
  assert.equal(membershipSummary(member, '2026-12-22').daysLeft, 25);
});

test('every term is listed with its state, so nothing is hidden behind a date', () => {
  const s = membershipSummary(member, '2026-12-22');
  assert.deepEqual(s.terms.map((t) => [t.start, t.end, t.state]), [
    ['2026-12-17', '2027-01-16', 'current'],
    ['2027-01-17', '2027-03-17', 'scheduled'],
  ]);
});

test('a member with no booked term has no renewed line', () => {
  const one = {...member, expires: '2027-01-16', membershipPeriods: [{id: 'p1', start: '2026-12-17', end: '2027-01-16'}]};
  const s = membershipSummary(one, '2026-12-22');
  assert.equal(s.currentEnd, '2027-01-16');
  assert.equal(s.renewedTo, null);
});

test('a cancelled term never counts as a renewal', () => {
  const cancelled = {...member, membershipPeriods: [
    {id: 'p1', start: '2026-12-17', end: '2027-01-16'},
    {id: 'p2', start: '2027-01-17', end: '2027-03-17', cancelled: true},
  ]};
  assert.equal(membershipSummary(cancelled, '2026-12-22').renewedTo, null);
});

test('a member with no terms at all falls back to the stored expiry, and days never go negative', () => {
  const bare = {id: 'm2', name: 'Bare', branch: 'main', phone: '01000000000', joined: '2026-01-01', expires: '2026-12-01'};
  const s = membershipSummary(bare, '2026-12-22');
  assert.equal(s.currentEnd, '2026-12-01');
  assert.equal(s.daysLeft, 0);
  assert.deepEqual(s.terms, []);
});
