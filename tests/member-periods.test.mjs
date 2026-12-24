// 24 December 2026: #1061 shipped the member card's terms list (item 2 of Ahmed's four renewals
// fixes) and merged without the tests written for it - `operations.test.mjs` and `e2e/screens.mjs`
// on main mention MemberPeriods nowhere. Published behaviour with no coverage is what breaks a
// month later with nobody watching, so the behaviour is pinned here.
//
// This file deliberately imports nothing from `app/lib/domain.ts`: that module pulls
// `club-design.ts` and with it a runtime dependency, which makes a text-level suite fail on any
// machine where node_modules is not installed. `membership-periods.ts` only takes a `Member` type,
// so a literal member is enough and this runs on a bare `node --test`.
//
// Two things are pinned, because they can regress independently:
//   1. the data the card reads: a member who has already booked their next term has two terms, the
//      second one 'scheduled', and "ends" is the term they are in - not the last booked one;
//   2. the card actually renders that list, so the panel cannot go back to showing one date.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {displayExpiry,membershipPeriods,membershipSummary} from '../app/lib/membership-periods.ts';

// A member on a 30-day plan from 17 Oct (ends 15 Nov) who then booked their next term early:
// the shape `plan.assign` writes - a second period that starts the day the first one ends.
const member = {
  id: 'member-1', name: 'Reserved member', branch: 'main', joined: '2026-09-01',
  expires: '2026-12-16',
  membershipPeriods: [
    {id: 'p1', plan: 'plan-1', start: '2026-10-17', end: '2026-11-15', visits: null},
    {id: 'p2', plan: 'plan-1', start: '2026-11-16', end: '2026-12-16', visits: null},
  ],
};

test('a booked next term is a second term, listed as scheduled', () => {
  assert.equal(membershipPeriods(member).length, 2, 'the renewal adds a second term, it does not replace the first');
  const summ = membershipSummary(member, '2026-10-18');
  assert.equal(summ.terms.length, 2);
  assert.equal(summ.terms[0].state, 'current');
  assert.equal(summ.terms[1].state, 'scheduled', 'the term that has not started yet reads as scheduled');
  assert.equal(summ.terms[1].start, '2026-11-16', 'it starts the day after the term in hand ends');
});

test('"ends" is the term the member is in, and the booked end is named separately', () => {
  const summ = membershipSummary(member, '2026-10-18');
  assert.equal(summ.currentEnd, '2026-11-15');
  assert.equal(displayExpiry(member, '2026-10-18'), '2026-11-15', 'the card shows the end of the term they are in');
  assert.equal(summ.renewedTo, summ.terms[1].end, 'the booked end is reported on its own, not as the expiry');
  assert.notEqual(summ.renewedTo, summ.currentEnd);
});

test('once the booked term starts it is the current one and nothing is left scheduled', () => {
  const summ = membershipSummary(member, '2026-11-20');
  assert.equal(summ.terms[0].state, 'ended');
  assert.equal(summ.terms[1].state, 'current');
  assert.equal(summ.renewedTo, null, 'there is no later booked end to report');
});

test('a cancelled term is listed as cancelled and never becomes the expiry', () => {
  const withCancelled = {
    ...member,
    membershipPeriods: [
      member.membershipPeriods[0],
      {...member.membershipPeriods[1], cancelled: true},
    ],
  };
  const summ = membershipSummary(withCancelled, '2026-10-18');
  assert.equal(summ.terms[1].state, 'cancelled');
  assert.equal(displayExpiry(withCancelled, '2026-10-18'), '2026-11-15');
  assert.equal(summ.renewedTo, null, 'a cancelled term is not a booked end');
});

test('the member card renders the terms list, not a single date', () => {
  const console_ = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
  assert.match(console_, /import MemberPeriods from '\.\/member-periods'/, 'the card component is imported');
  assert.match(console_, /<MemberPeriods member=\{m\} today=\{dayAt\(now,p\.state\.settings\.timezone\)\}/, 'and rendered for the open member');
  const periods = readFileSync(new URL('../app/member-periods.tsx', import.meta.url), 'utf8');
  assert.match(periods, /export default function MemberPeriods/);
  // The card labels a booked term «محجوزة / Booked» - not the summary's 'scheduled', which is the
  // data's word for it. Both are pinned: the data state above, the label the member reads here.
  assert.match(periods, /future\?t\('محجوزة','Booked'\)/, 'a reserved term is labelled as booked');
  // The panel's own summary line, which is what the review saw: it prints every term, with the
  // scheduled one marked, instead of one expiry date.
  assert.match(console_, /summ\.terms\.map\(/, 'the summary prints the whole list');
  assert.match(console_, /state==='scheduled'/, 'and marks the booked term');
});
