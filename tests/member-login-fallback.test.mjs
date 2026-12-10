import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

// The 4s reveal is gone on purpose: a cold container answers /api/member-portal in ~17s, and
// the timer painted the PIN form over a member who was already signed in. The form may only
// appear when the request itself answers (401 or an error), or the watchdog below says the
// first load produced nothing.
test('no timer reveals the sign-in form while the first request is in flight', () => {
  assert.ok(!/revealLogin|loginFallback/.test(app), 'there must be no timer that guesses a signed-out member');
  assert.ok(!/setTimeout\([^)]*4000\)/.test(app), 'no 4s reveal may come back');
});

test('a load that never starts is still not stuck on the skeleton, on a watchdog that outlasts the request', () => {
  const match = app.match(/if\(!loading\)return;const id=setTimeout\(\(\)=>\{([^}]*)\},(\d+)\)/);
  assert.ok(match, 'the watchdog effect must stay');
  assert.match(match[1], /setLoading\(false\)/, 'the watchdog has to end the skeleton');
  assert.ok(Number(match[2]) > 20000, 'the watchdog must outlast the request own 20s timeout, so it never races a slow answer');
});

test('a settled request is the only other thing that ends the skeleton early', () => {
  assert.match(app, /const r=await fetch\('\/api\/member-portal\?'/, 'the load request must still be awaited before the state changes');
  assert.ok(!/setLoading\(false\);\s*setLoginMessage/.test(app.slice(0, app.indexOf('const init='))), 'the load path must not fall through to a login message before the request settles');
});
