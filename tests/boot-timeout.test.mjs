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
  // 24 December 2026, second pass: the watchdog ran from the effect, so the error line arrived 13-15
  // seconds after the load. The budget is now measured from navigation start.
  assert.match(workspace, /const BOOT_BUDGET_MS=10000;/, 'ten seconds from the load, at most');
  assert.match(workspace, /const since=typeof performance!=='undefined'\?performance\.now\(\):0;/, 'measured from navigation start');
  assert.match(workspace, /const remaining=Math\.max\(0,BOOT_BUDGET_MS-since\);/, 'what is left of the budget, not a fresh twelve seconds');
  // 24 December 2026, third pass: the watchdog set an error string that is not a key in `errors`,
  // so the splash rendered the failure copy - "your data was not replaced" - for a request that
  // had not failed. A slow boot is its own state now, with the same two actions.
  assert.match(workspace, /setTimeout\(\(\)=>\{setSlow\(true\);/, 'a splash watchdog shows the line and the retry button');
  assert.match(workspace, /const \[slow,setSlow\]=useState\(false\);/, 'a slow boot is its own state, not a failure');
  assert.match(workspace, /\{slow\?<><p>\{t\("التحميل بياخد وقت أطول/, 'and the splash says the load is slow, not that the data was lost');
  // The test has to fall if the screen goes back to telling the reader something about their data
  // on a slow load. Shape assertions alone would pass a rename; these fail on the behaviour.
  assert.doesNotMatch(workspace, /setTimeout\(\(\)=>setError\(/, 'no watchdog path sets a failure');
  const slowBranch = workspace.slice(workspace.indexOf('{slow?'), workspace.indexOf('{slow?') + 900);
  assert.ok(slowBranch.length > 200, 'the slow branch is where the test says it is');
  assert.doesNotMatch(slowBranch, /errors\.unavailable|errors\[/, 'the slow line never renders the failure copy');
  // And the line has to stay: an automatic retry with no packet put the animation back 4 seconds later.
  assert.match(workspace, /const serviceRetry=\(\)=>\{if\(!packetRef\.current\)return;/, 'no automatic retry while the splash is up');
  // The splash renders the retry button from `error`; a watchdog that never sets it would be silent.
  assert.match(workspace, /error\?<><p>\{errors\[error\]\?\?errors\.unavailable\}<\/p>/, 'the error state is what replaces the animation');
});

test('a retry that fails twice offers the reload, so the way out is not the same broken action', () => {
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /const \[bootTries,setBootTries\]=useState\(0\);/, 'the splash counts its own retries');
  assert.match(workspace, /onClick=\{\(\)=>\{setBootTries\(n=>n\+1\);void load\(\);\}\}/, 'the retry button counts before it retries');
  assert.match(workspace, /bootTries>=2&&<button[^>]*onClick=\{\(\)=>location\.reload\(\)\}/, 'after two failures the page reload is offered');
});

test('a successful packet marks the boot as finished, so a slow-boot report is not sent for a boot that landed', () => {
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /__gymegBoot\?:\{ready\?:boolean\}\}\)\.__gymegBoot;if\(b\)b\.ready=true;/, 'applyPacket marks the boot ready');
});
