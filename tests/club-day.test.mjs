import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CLUB_TIMEZONE, clubDay} from '../app/lib/club-day.ts';

// The defect this guards: a club day was read from `new Date().toISOString().slice(0, 10)`,
// which is the UTC slice, so between 00:00 and 02:00 Cairo every "today" was still
// yesterday. It was fixed in #411 (2026-12-10) by putting the rule in one place and having
// the call sites ask it: the SMS test quota, the transfer-day check and the WhatsApp
// template sample date. Each case below is an instant where the UTC slice and the Cairo
// calendar day disagree, so a revert to the slice fails here instead of on the desk.
const utcSlice = (at) => new Date(at).toISOString().slice(0, 10);

test('a club day is the Cairo calendar day, and the module says which timezone that is', () => {
  assert.equal(CLUB_TIMEZONE, 'Africa/Cairo');
});

test('just after midnight in Cairo the club day has already turned over', () => {
  // 2026-12-11 01:30 Cairo (UTC+2 in winter) is still 2026-12-10 in UTC.
  const at = Date.UTC(2026, 11, 10, 23, 30);
  assert.equal(utcSlice(at), '2026-12-10', 'the UTC slice is the day behind');
  assert.equal(clubDay(at), '2026-12-11', 'a number of milliseconds is read as an instant');
  assert.equal(clubDay(new Date(at)), '2026-12-11', 'a Date is read as an instant');
  assert.equal(clubDay(new Date(at).toISOString()), '2026-12-11', 'an ISO string is read as an instant');
});

test('the same holds on a summer night, when Cairo is three hours ahead', () => {
  // 2026-06-16 00:30 Cairo (UTC+3 under DST) is 2026-06-15 in UTC.
  const at = Date.UTC(2026, 5, 15, 21, 30);
  assert.equal(utcSlice(at), '2026-06-15');
  assert.equal(clubDay(at), '2026-06-16');
});

test('the club day follows the Cairo offset across both daylight-saving changes', () => {
  // Cairo leaves DST on the last Thursday of October: 2026-10-29 24:00 local becomes
  // 23:00, so 21:00 UTC is the moment the offset goes +3 to +2. One minute earlier the
  // wall clock reads 23:59 on the 29th; one minute later it reads 23:00 on the 29th again.
  // A fixed +3 offset would call 21:00 UTC the 30th, so this pair cannot be satisfied by
  // any single offset.
  assert.equal(clubDay(Date.UTC(2026, 9, 29, 20, 59)), '2026-10-29', '23:59 Cairo on the 29th under EEST');
  assert.equal(clubDay(Date.UTC(2026, 9, 29, 21, 0)), '2026-10-29', '23:00 Cairo on the 29th, now EET');
  assert.equal(clubDay(Date.UTC(2026, 9, 29, 22, 30)), '2026-10-30', '00:30 Cairo on the 30th');
  // Cairo enters DST on the last Friday of April: 2026-04-24 00:00 local becomes 01:00,
  // so 22:00 UTC is the moment the offset goes +2 to +3. A fixed +3 offset would call
  // 21:59 UTC the 24th.
  assert.equal(clubDay(Date.UTC(2026, 3, 23, 21, 59)), '2026-04-23', '23:59 Cairo on the 23rd under EET');
  assert.equal(clubDay(Date.UTC(2026, 3, 23, 22, 0)), '2026-04-24', '01:00 Cairo on the 24th, now EEST');
});

test('the answer is a calendar day and never a timestamp', () => {
  for (const at of [Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 11, 31, 23, 59, 59, 999), Date.now()]) {
    const day = clubDay(at);
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/, `${day} is not YYYY-MM-DD`);
    assert.equal(day.length, 10);
  }
});

test('the timezone argument is honoured, so the Cairo default is doing the work', () => {
  const at = Date.UTC(2026, 11, 10, 23, 30);
  assert.equal(clubDay(at, 'UTC'), utcSlice(at), 'asked for UTC the function agrees with the slice');
  assert.equal(clubDay(at, 'Africa/Cairo'), '2026-12-11');
});
