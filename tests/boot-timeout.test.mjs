// 24 December 2026: a reception screen sat on the splash for 96 seconds, 1 load in 3, with no error
// and no timeout. The HTML had 35 characters of text, so the hang was in the server boot awaits,
// which had no ceiling at all; the client fetch allowed 45 seconds. Nothing may wait forever.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the server boot waits at most 8 seconds, then shows the outage screen with its action', () => {
  const page = read('app/page.tsx');
  assert.match(page, /const BOOT_WAIT_MS=8000;/, 'a named ceiling');
  assert.match(page, /await bounded\(authState\(\)\)/, 'the auth read is bounded');
  assert.match(page, /await bounded\(commercialContext\(/, 'and so is the club context read');
  assert.match(page, /catch\{return <ServiceDown\/>;\}/, 'a timed-out auth read renders the outage screen, not a blank shell');
  assert.match(page, /error\.message==='boot-timeout'.*return <ServiceDown\/>/, 'a timed-out club read does the same');
  // The outage screen must carry an action, or the person is still stuck.
  const down = read('app/service-down.tsx');
  assert.match(down, /حاول تاني/, 'the screen offers "try again"');
});

test('the client boot has a ceiling and a way out of the splash', () => {
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /AbortSignal\.timeout\(12000\)/, 'the boot fetch gives up after 12 seconds');
  assert.doesNotMatch(workspace, /AbortSignal\.timeout\(45000\)/, 'the 45-second boot wait is gone');
  assert.match(workspace, /setTimeout\(\(\)=>setError\(t\("الخدمة مش متاحة — جاري إعادة المحاولة\.\.\.","Service unavailable — retrying\.\.\."\)\),12000\)/, 'a splash watchdog shows the line and the retry button');
  // The splash renders the retry button from `error`; a watchdog that never sets it would be silent.
  assert.match(workspace, /error\?<><p>\{errors\[error\]\?\?errors\.unavailable\}<\/p>/, 'the error state is what replaces the animation');
});
