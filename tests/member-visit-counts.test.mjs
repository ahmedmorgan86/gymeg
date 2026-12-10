import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../app/member/member-dashboard.tsx', import.meta.url), 'utf8');
const counts = readFileSync(new URL('../app/lib/arabic-count.ts', import.meta.url), 'utf8');

test('the visit counter uses the Arabic agreement forms, never a fixed plural after a number', () => {
  assert.match(app, /arabicCount\(data\.visits\.length,arabicForms\.visit\)/, 'the recorded-visits counter must agree with its number');
  assert.ok(!/\{data\.visits\.length\}<small>\{t\('زيارة'/.test(app), 'a bare number in front of a fixed noun is the bug he saw');
});

test('the last-7-days card uses the same agreement forms', () => {
  assert.match(dashboard, /arabicCount\(weekly,arabicForms\.visit\)/, 'the weekly visit count must agree with its number');
  assert.ok(!/\{weekly\} <small>\{t\('زيارات'/.test(dashboard), 'the fixed plural «زيارات» after a number must go');
});

test('a visit with more than one session says so, so the history cannot read as several visits', () => {
  assert.match(app, /member-visit-session-count/, 'the visit must label its sessions');
  assert.match(app, /v\.sessions\.length>1/, 'the label only appears when the visit really has several sessions');
});

test('the shared forms carry the one, two, few and many Arabic words', () => {
  for (const word of ['زيارة واحدة', 'زيارتين', 'زيارات']) {
    assert.ok(counts.includes(word), `arabic-count must keep the form ${word}`);
  }
});

test('a stuck first load can never leave the member on the preparing skeleton', () => {
  assert.ok(!/if\(preview\|\|refreshing\.current\)return false/.test(app), 'the old guard blocked every retry while one request was in flight');
  assert.match(app, /refreshing\.current\?\.abort\(\);\s*\n\s*const controller=new AbortController\(\)/, 'a new load must abort the stale request and start fresh');
  assert.match(app, /setTimeout\(\(\)=>\{setLoading\(false\);setLoginMessage/, 'a watchdog must end the skeleton with a reason the member can act on');
});
