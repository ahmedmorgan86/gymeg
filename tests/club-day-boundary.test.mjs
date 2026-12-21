import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clubDay, isClubDayNotAfterToday} from '../app/lib/club-day.ts';

// 00:30 Cairo on 16 Dec 2026 is 22:30Z on 15 Dec. This is the hour #411 was about: the UTC slice
// is still yesterday, so anything that takes "today" from toISOString() turns its day over at
// 02:00 Cairo instead of at midnight.
const afterMidnight = new Date('2026-12-15T22:30:00Z');
const utcSlice = (at) => at.toISOString().slice(0, 10);

test('the club day is the Cairo day just after midnight, and the UTC slice is not', () => {
  assert.equal(utcSlice(afterMidnight), '2026-12-15', 'the UTC slice is a day behind at 00:30 Cairo');
  assert.equal(clubDay(afterMidnight), '2026-12-16', 'the club day is already the 16th');
});

test('a transfer dated today in Cairo is accepted just after midnight', () => {
  // What the transfer check used to do: refuse anything after the UTC slice.
  assert.ok('2026-12-16' > utcSlice(afterMidnight), 'the old rule refused a transfer dated today');
  assert.equal(isClubDayNotAfterToday('2026-12-16', afterMidnight), true, 'today in Cairo is accepted');
  assert.equal(isClubDayNotAfterToday('2026-12-15', afterMidnight), true, 'yesterday is still accepted');
  assert.equal(isClubDayNotAfterToday('2026-12-17', afterMidnight), false, 'tomorrow in Cairo is refused');
  assert.equal(isClubDayNotAfterToday('2026-02-30', afterMidnight), false, 'an impossible date is refused');
  assert.equal(isClubDayNotAfterToday('16/12/2026', afterMidnight), false, 'a non ISO day is refused');
});
