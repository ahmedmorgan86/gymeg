import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

test('the 4s login fallback cannot paint the sign-in form while the first request is in flight', () => {
  const match = app.match(/const revealLogin=useEffectEvent\(\(\)=>\{([^}]*)\}\);/);
  assert.ok(match, 'revealLogin must still exist as the safety net for a load that never started');
  assert.match(match[1], /!refreshing\.current/, 'a request on the wire is a member who is signed in, so the fallback must stand down');
  assert.match(match[1], /setLoading\(false\)/, 'the fallback still has to end the skeleton when nothing is on the wire');
});

test('the fallback still runs on its own timer, so a load that never starts is not stuck on the skeleton', () => {
  assert.match(app, /setTimeout\(\(\)=>revealLogin\(\),4000\)/, 'the fallback timer must survive, only its guard changed');
});

test('a settled request is the only other thing that ends the skeleton early', () => {
  assert.match(app, /const r=await fetch\('\/api\/member-portal\?'/, 'the load request must still be awaited before the state changes');
  assert.ok(!/setLoading\(false\);\s*setLoginMessage/.test(app.slice(0, app.indexOf('const init='))), 'the load path must not fall through to a login message before the request settles');
});
