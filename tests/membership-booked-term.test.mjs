// A member who has already booked the next term is not running out.
//
// Measured on gymeg.com 26 December: Ahmed Morgan holds 2026-11-28 → 2026-12-27 and, already paid
// for, 2026-12-28 → 2027-01-26. The members table read the term he is in and called him «قريب من
// الانتهاء» on 27/12, and the reminder text said the same while the reminder itself was scheduled
// on 2027-01-26. One number was carrying two meanings. These assertions pin the two apart: the
// warning and the remaining days follow the last booked end, and the term they are in today is a
// separate figure.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState, addDays, days} from '../app/lib/domain.ts';
import {memberSummary} from '../app/lib/member-console.ts';
import {bookedExpiry} from '../app/lib/membership-periods.ts';
import {dueMessagesReport} from '../app/lib/whatsapp.ts';

const NOW = '2026-12-26T10:00:00.000Z';
const TODAY = '2026-12-26';

function club({currentEnd, bookedEnd}) {
  const s = emptyState();
  s.settings.timezone = 'Africa/Cairo';
  s.settings.receptionPolicy = {autoExitMinutes: 120, warningDays: 5, blockDebt: false};
  s.members.push({
    id: 'm1', name: 'Ahmed Morgan', phone: '+201000000001', joined: '2026-11-28',
    expires: bookedEnd ?? currentEnd, demo: false, archived: false, branch: 'main', consent: true,
    whatsapp: {enabled: true, at: NOW, actor: 'test'},
    membershipPeriods: [
      {id: 'p1', plan: 'plan', start: '2026-11-28', end: currentEnd, visits: null},
      ...(bookedEnd ? [{id: 'p2', plan: 'plan', start: addDays(currentEnd, 1), end: bookedEnd, visits: null}] : []),
    ],
  });
  return s;
}

test('a booked term keeps the member active and moves the warning to the last booked end', () => {
  const s = club({currentEnd: '2026-12-27', bookedEnd: '2027-01-26'});
  const m = s.members[0];
  assert.equal(bookedExpiry(m), '2027-01-26', 'the last booked end, not the term they are in');
  const summary = memberSummary(s, m, NOW);
  assert.equal(summary.status, 'active', 'one day left in the current term is not a renewal warning when the next term is paid for');
  assert.equal(summary.remaining, days(TODAY, '2027-01-26'), 'remaining counts to the last booked end');
  assert.equal(summary.daysToCurrentEnd, 1, 'the term they are in still reports its own end');
});

test('without a booked term the member reads exactly as before', () => {
  const s = club({currentEnd: '2026-12-27'});
  const summary = memberSummary(s, s.members[0], NOW);
  assert.equal(summary.status, 'warning', 'a member with nothing booked is still warned before they lapse');
  assert.equal(summary.remaining, 1);
  assert.equal(summary.daysToCurrentEnd, 1);
});

test('the renewal reminder is scheduled on the last booked end, and its text agrees', () => {
  const s = club({currentEnd: '2026-12-27', bookedEnd: '2027-01-26'});
  const rule = {
    id: '11111111-1111-4111-8111-111111111111', branch: 'main', name: 'تجديد', kind: 'renewal',
    enabled: true, time: '09:00', template: 'renewal_due', language: 'ar', createdAt: '2026-12-01', offset: days(TODAY, '2027-01-26'),
    parameters: ['{expires}'],
  };
  const due = dueMessagesReport(s, rule, NOW);
  assert.equal(due.jobs.length, 1, 'the reminder fires once, on the last booked end');
  assert.equal(due.jobs[0].occurrence, '2027-01-26', 'not on 2026-12-27, the end of the term they are in');
  assert.equal(due.jobs[0].parameters[0], '26/01/2027', 'the message says the same date it was scheduled on');
  assert.notEqual(due.jobs[0].parameters[0], '27/12/2026', 'it must not name the end of the term they are in');

  const tooSoon = dueMessagesReport(s, {...rule, offset: 1}, NOW);
  assert.equal(tooSoon.jobs.length, 0, 'a member with 31 days left booked is not due a renewal reminder');
});

test('the summary carries the booked end, and the row shows both dates only when a later term exists', async () => {
  const {readFileSync} = await import('node:fs');
  const booked = club({currentEnd: '2026-12-27', bookedEnd: '2027-01-26'});
  assert.equal(memberSummary(booked, booked.members[0], NOW).renewsUntil, '2027-01-26', 'the row can name the booked end without recomputing it');
  const alone = club({currentEnd: '2026-12-27'});
  assert.equal(memberSummary(alone, alone.members[0], NOW).renewsUntil, '2026-12-27', 'with no booked term the two dates are the same day, so the row shows one date');
  const row = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
  assert.match(row, /x\.renewsUntil&&x\.period\?\.end&&x\.renewsUntil>x\.period\.end/, 'the second date is printed only when it is later than the term they are in');
  assert.match(row, /مجدّد حتى/, 'the row says «مجدّد حتى» for the booked end');
  assert.match(row, /ساري حتى/, 'and «ساري حتى» for the term they are in today');
});
