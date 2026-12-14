import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clubDay, isClubDayNotAfterToday} from '../app/lib/club-day.ts';

// 00:30 Cairo on 16 Dec 2026 is 22:30Z on 15 Dec. This is the hour that #411 was about: the
// UTC slice is still yesterday, so anything that takes "today" from toISOString() turns its
// day over at 02:00 Cairo instead of midnight.
const afterMidnight = new Date('2026-12-15T22:30:00Z');
const utcSlice = (at) => at.toISOString().slice(0, 10);

test('the club day is the Cairo day just after midnight, and the UTC slice is not', () => {
  assert.equal(utcSlice(afterMidnight), '2026-12-15', 'the UTC slice is a day behind at 00:30 Cairo');
  assert.equal(clubDay(afterMidnight), '2026-12-16', 'the club day is already the 16th');
});

test('a transfer dated today in Cairo is accepted just after midnight', () => {
  // What the transfer check used to do: reject anything after the UTC slice.
  assert.ok('2026-12-16' > utcSlice(afterMidnight), 'the old rule refused a transfer dated today');
  assert.equal(isClubDayNotAfterToday('2026-12-16', afterMidnight), true, 'today in Cairo is accepted');
  assert.equal(isClubDayNotAfterToday('2026-12-15', afterMidnight), true, 'yesterday is still accepted');
  assert.equal(isClubDayNotAfterToday('2026-12-17', afterMidnight), false, 'tomorrow in Cairo is refused');
  assert.equal(isClubDayNotAfterToday('2026-02-30', afterMidnight), false, 'an impossible date is refused');
  assert.equal(isClubDayNotAfterToday('16/12/2026', afterMidnight), false, 'a non ISO day is refused');
});

test('both backends take the transfer day from the same rule', () => {
  for (const file of ['app/lib/commercial.ts', 'app/lib/firestore-commercial.ts']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(source, /isClubDayNotAfterToday/, `${file} does not use the shared transfer-day rule`);
  }
});

// The send path cannot be driven without a database here, so the guard is on the source: these
// files must not compute a day from the UTC slice again. Each one did, and the cap day, the
// manual-send occurrence and the auto-reply date all turned over at 02:00 Cairo because of it.
const SEND_PATH_FILES = [
  'app/api/whatsapp/worker/pull/route.ts',
  'app/api/whatsapp/worker/report/route.ts',
  'app/api/whatsapp/route.ts',
  'app/api/whatsapp/wpp-webhook/route.ts',
  'app/announcements.tsx',
];

test('no file in the send path takes a day from the UTC slice', () => {
  for (const file of SEND_PATH_FILES) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/, `${file} still takes today from the UTC slice`);
    assert.doesNotMatch(source, /nowStamp\.toISOString\(\)\.slice\(0, ?10\)/, `${file} still takes its log date from the UTC slice`);
    assert.match(source, /clubDay/, `${file} does not use the club day`);
  }
});
