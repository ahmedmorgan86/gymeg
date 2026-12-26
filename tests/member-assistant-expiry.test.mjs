// The member portal's assistant answers «متى ينتهي اشتراكي؟» with the end of the term they are in
// today, and stayed silent about the term they have already paid for.
//
// Measured 26 December 2026: Ahmed Morgan holds 2026-11-28 → 2026-12-27 and, already paid for,
// 2026-12-28 → 2027-01-26. memberView sends both (expires = displayExpiry, renewsUntil =
// bookedExpiry); the answer named only 27/12, so a member paid through January was told their
// membership ends tomorrow. This pins the second date to the answer.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../app/member/member-assistant.tsx', import.meta.url), 'utf8');
const answer = source.slice(source.indexOf('متى ينتهي اشتراكي'), source.indexOf('متى ينتهي اشتراكي') + 1400);

test('the membership answer names the booked end as well as the term in progress', () => {
  assert.match(answer, /renewsUntil/, 'it reads the booked end off the payload');
  assert.match(answer, /renewsUntil > data\.member\.expires/, 'and only when it is later than the term in progress');
  assert.match(answer, /مجدّد حتى/, 'the member sees «مجدّد حتى» with the booked date');
  assert.match(answer, /renewed until/, 'and the English answer says the same');
});
