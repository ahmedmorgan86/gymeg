// Registering an address that already has an account must say so, and must not send a
// confirmation mail or a signup alert for an account that was never created. The provider's
// reply cannot carry that answer: on 18 December a duplicate came back as a plain 200 with a
// "confirmation sent" message and a full identity list. The decision is our own database, taken
// before anything is sent. These tests hold that order and both refusals.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the database answers before the provider is called', () => {
  const src = read('app/api/register/route.ts');
  const check = src.indexOf('await emailAlreadyRegistered(credentials.email)');
  const signUp = src.indexOf('auth.auth.signUp(');
  assert.ok(check > 0, 'the address is checked');
  assert.ok(signUp > 0, 'the provider is called');
  assert.ok(check < signUp, 'the check runs first, so a duplicate never reaches the provider');
});

test('an address that exists is refused before anything is sent', () => {
  const src = read('app/api/register/route.ts');
  assert.match(src, /answer === 'exists'[^\n]*email_exists[^\n]*409/, 'a known duplicate is a 409');
});

test('a check that could not run does not fall through to the provider', () => {
  const src = read('app/api/register/route.ts');
  assert.match(src, /answer === 'unknown'[^\n]*connection[^\n]*503/, 'an unanswered check asks the person to retry');
  assert.doesNotMatch(src, /return false;/, 'an unreadable answer is not silently treated as "no account"');
});

test('the migration defines the function without needing an auth schema at creation time', () => {
  const sql = read('supabase/migrations/20261218210000_auth_email_exists.sql');
  assert.match(sql, /create or replace function gymos\.auth_email_exists/);
  assert.match(sql, /returns boolean/);
  assert.match(sql, /security definer/, 'the application role does not read auth directly');
  assert.match(sql, /language plpgsql/, 'a sql body is parsed at creation and fails where auth.users is absent');
  assert.match(sql, /grant execute on function gymos\.auth_email_exists\(text\) to gymos_app/);
});

test('a 200 from the provider is not an account: the row is checked before success', () => {
  const src = read('app/api/register/route.ts');
  const after = src.indexOf('const created = await emailAlreadyRegistered(credentials.email)');
  const ok = src.lastIndexOf("return { status: 200, body: { ok: true } }");
  assert.ok(after > 0, 'the account is looked up after the provider answers');
  assert.ok(ok > after, 'the success answer comes after that lookup');
  const guard = src.indexOf("created !== 'exists'");
  assert.ok(guard > after, 'the row check decides the answer');
  assert.ok(src.indexOf("signup_failed", guard) > guard, 'no row means no success');
});

test('a provider refusal keeps its own meaning', () => {
  const src = read('app/api/register/route.ts');
  assert.match(src, /rateLimited[^\n]*429/, 'a rate limit is a 429, not a success');
  assert.match(src, /signup_failed/, 'anything else is a 502 with a code');
  assert.doesNotMatch(src, /error: 'auth_failed'/, 'the flat auth_failed code is gone');
});
