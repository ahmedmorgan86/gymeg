// 23 December 2026: Ahmed's words were that a club whose subscription ended «ميسمحش بالدخول ليه
// نهائيا» - not let in at all - and that an open session is kicked out when the subscription ends.
// What shipped before was a workspace lock: the club could still sign in and look around the
// account area. These checks pin the sign-in refusal and the per-request gate.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loginRefusalFrom} from '../app/lib/licensing.ts';
import {loginMessage} from '../app/lib/login-errors.ts';
import {subscriptionLockCopy} from '../app/lib/subscription-copy.ts';

const at = Date.parse('2026-12-23T12:00:00Z');
const base = {plan_id: 'basic', status: 'active', starts_at: '2026-12-01T00:00:00Z', maintenance_until: null, limits: {branches: 1, members: 150, staff: 5}, revision: 1};
const licence = (over = {}) => ({...base, mode: 'monthly', ends_at: '2027-01-01T00:00:00Z', ...over});

test('an account with no club is never refused: sign-up has to be able to sign in', () => {
  assert.equal(loginRefusalFrom([], at), null);
});

test('every club closed refuses the sign-in, and says which kind of closed it is', () => {
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({ends_at: '2026-12-01T00:00:00Z'})}], at), 'subscriptionEnded');
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({mode: 'trial', ends_at: '2026-12-01T00:00:00Z'})}], at), 'trialExpired');
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({status: 'suspended'})}], at), 'subscriptionSuspended');
});

test('one open club is enough: the closed one answers with its own lock screen', () => {
  const clubs = [
    {plan_id: 'basic', license: licence({ends_at: '2026-12-01T00:00:00Z'})},
    {plan_id: 'standard', license: licence()},
  ];
  assert.equal(loginRefusalFrom(clubs, at), null);
});

test('grace keeps the club in, and a perpetual or not-yet-started licence is never closed', () => {
  // ends 1 December, three grace days: 3 December is still in, 5 December is out
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({ends_at: '2026-12-01T00:00:00Z', grace_until: '2026-12-04T00:00:00Z'})}], Date.parse('2026-12-03T12:00:00Z')), null);
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({ends_at: '2026-12-01T00:00:00Z', grace_until: '2026-12-04T00:00:00Z'})}], Date.parse('2026-12-05T12:00:00Z')), 'subscriptionEnded');
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({mode: 'perpetual', ends_at: null})}], at), null);
  assert.equal(loginRefusalFrom([{plan_id: 'basic', license: licence({starts_at: '2027-01-01T00:00:00Z'})}], at), null);
});

test('the platform owner is never refused, and neither is his own free club', () => {
  assert.equal(loginRefusalFrom([{plan_id: 'platform-owner-free', license: licence({mode: 'perpetual', ends_at: null})}], at), null);
});

test('a club that is actually near expiry still signs in, and is refused the day it closes', () => {
  const near = [{plan_id: 'basic', license: licence({ends_at: '2026-12-24T00:00:00Z'})}];
  assert.equal(loginRefusalFrom(near, at), null, 'one day left is still a working club');
  assert.equal(loginRefusalFrom(near, Date.parse('2026-12-27T12:00:00Z')), 'subscriptionEnded', 'past the grace window it is closed');
});

test('the sign-in route refuses at the auth boundary and throws the session away', () => {
  const route = readFileSync(new URL('../app/api/session/route.ts', import.meta.url), 'utf8');
  const signedIn = route.indexOf("if(!result.data.session)return reply({error:'auth_failed'},401);");
  const gateAt = route.indexOf('await loginRefusal(user)');
  const signOutAt = route.indexOf("signOut({scope:'local'})");
  const refuseAt = route.indexOf('return reply({error:refusal},403)');
  assert.ok(signedIn > 0, 'the password sign-in is still there');
  assert.ok(gateAt > signedIn, 'the licence is read after the password is accepted');
  assert.ok(signOutAt > gateAt, 'the session it just created is signed out, not left for the browser');
  assert.ok(refuseAt > signOutAt, 'and the answer is a refusal with the code');
});

test('Google is not a way around a closed club', () => {
  const callback = readFileSync(new URL('../app/api/auth/google/callback/route.ts', import.meta.url), 'utf8');
  const gates = callback.match(/await loginRefusal\(/g) ?? [];
  assert.equal(gates.length, 3, 'every path that creates a session is gated: handoff, cookie, legacy');
});

test('the person who is refused reads the club lock copy, not "invalid credentials"', () => {
  for (const code of ['trialExpired', 'subscriptionEnded', 'subscriptionSuspended']) {
    assert.equal(loginMessage(code, true), subscriptionLockCopy(code, true, '').body);
    assert.equal(loginMessage(code, false), subscriptionLockCopy(code, false, '').body);
  }
  assert.match(loginMessage('subscriptionEnded', true), /البيانات كلها محفوظة/);
});

test('an open session is gated against the expiry time on every request, not a cached flag', () => {
  const context = readFileSync(new URL('../app/lib/server-workspace.ts', import.meta.url), 'utf8');
  assert.match(context, /const closed=allowClosedTrial\?null:closedCode\(club\.license\);/, 'computed from the licence row on the request');
  assert.match(context, /throw new CommercialError\(closed,403\)/, 'and the request is refused');
  assert.doesNotMatch(context, /cached|memo|globalThis\./, 'nothing is cached across requests');
});
