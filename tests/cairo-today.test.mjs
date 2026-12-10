/**
 * «today» is the club's day in Cairo, never the UTC date. Between midnight and
 * 02:00 Cairo the UTC date is still yesterday, which refused a transfer dated
 * today and reset the SMS test counter early.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayAt } from '../app/lib/domain.ts';

test('the club day is Cairo, so 00:30 Cairo is already the new day while UTC is not', () => {
  const justAfterMidnight = '2026-12-09T22:30:00.000Z'; // 00:30 on 10 Dec in Cairo
  assert.equal(dayAt(justAfterMidnight, 'Africa/Cairo'), '2026-12-10');
  assert.equal(justAfterMidnight.slice(0, 10), '2026-12-09');
});

test('neither the transfer date check nor the SMS test counter uses the UTC date', () => {
  const commercial = readFileSync(new URL('../app/lib/commercial.ts', import.meta.url), 'utf8');
  assert.ok(!commercial.includes("new Date().toISOString().slice(0,10)"), 'commercial.ts still compares against the UTC date');
  assert.match(commercial, /dayAt\(new Date\(\)\.toISOString\(\),'Africa\/Cairo'\)/);

  const sms = readFileSync(new URL('../app/api/sms-settings/route.ts', import.meta.url), 'utf8');
  assert.ok(!sms.includes('new Date().toISOString().slice(0,10)'), 'sms-settings still keys its counter on the UTC date');
  assert.match(sms, /dayAt\(new Date\(\)\.toISOString\(\),'Africa\/Cairo'\)/);
});
