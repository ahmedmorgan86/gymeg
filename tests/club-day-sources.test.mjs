import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Where a day is taken from the UTC slice instead of the club calendar it is almost always the
// same line: `new Date().toISOString().slice(0, 10)`. Every file below did that, and every one of
// them turned its day over at 02:00 Cairo instead of at midnight.
const SEND_PATH_FILES = [
  'app/api/whatsapp/worker/pull/route.ts',
  'app/api/whatsapp/worker/report/route.ts',
  'app/api/whatsapp/route.ts',
  'app/api/whatsapp/wpp-webhook/route.ts',
];

test('both backends take the transfer day from the same rule', () => {
  for (const file of ['app/lib/commercial.ts', 'app/lib/firestore-commercial.ts']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(source, /isClubDayNotAfterToday/, `${file} does not use the shared transfer-day rule`);
  }
});

// The send path cannot be driven without a database here, so the guard is on the source.
test('no file in the send path takes a day from the UTC slice', () => {
  for (const file of SEND_PATH_FILES) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/, `${file} still takes today from the UTC slice`);
    assert.match(source, /clubDay/, `${file} does not use the club day`);
  }
});
