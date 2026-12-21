import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carrySessionCookie } from '../app/lib/recovery-redirect.ts';

const route = readFileSync(new URL('../app/auth/callback/recovery/route.ts', import.meta.url), 'utf8');

test('the recovery session rides on the redirect the route builds itself', () => {
  const response = carrySessionCookie(Response.redirect('https://gymeg.com/auth/action?mode=resetPassword', 303), 'encoded-session');
  const cookie = response.headers.get('set-cookie') ?? '';
  assert.match(cookie, /^gymos_session=encoded-session/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=\d+/);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://gymeg.com/auth/action?mode=resetPassword');
});

test('nothing is added when the exchange wrote no session', () => {
  const response = carrySessionCookie(Response.redirect('https://gymeg.com/sign-in', 303), undefined);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('both recovery paths carry it: the token_hash link and the PKCE code', () => {
  // A recovery session lost on the way to the form is a password nobody can reset, so both
  // success branches have to carry the cookie they just set.
  const carried = route.match(/carrySessionCookie\(/g) ?? [];
  assert.equal(carried.length, 2);
  assert.match(route, /verifyEmailToken[\s\S]{0,400}carrySessionCookie\(/);
  assert.match(route, /exchangeCodeForSession[\s\S]{0,400}carrySessionCookie\(/);
  // The same-browser guard stays: a link opened elsewhere still refuses.
  assert.match(route, /pkce_verifier_missing[\s\S]{0,160}confirmation_same_browser/);
});
