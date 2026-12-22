// Registering an address that already has an account must not send a confirmation mail or a
// signup alert for an account that was never created, and must not tell the caller whether the
// address is registered. The provider's reply cannot carry that answer: on 18 December a
// duplicate came back as a plain 200 with a "confirmation sent" message and a full identity
// list. The decision is our own database, taken before anything is sent. These tests hold that
// order, the refusal, and the one answer.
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

test('an address that exists is refused before anything is sent, with the answer a new one gets', () => {
  const src = read('app/api/register/route.ts');
  assert.match(src, /answer === 'exists'\) return reply\(ACCEPTED, 200\)/, 'a known duplicate is refused with the shared answer');
  assert.doesNotMatch(src, /, 409\)|status: 409/, 'nothing on this route answers 409 any more');
  assert.doesNotMatch(src, /error: 'email_exists'/, 'the code that named the address is gone from every reply');
});

test('every path answers with the same body, so the reply cannot be used to test an address', () => {
  const src = read('app/api/register/route.ts');
  assert.match(src, /const ACCEPTED = \{ ok: true, message: 'check_email' \}/, 'one body is defined once');
  // Four ways to reach an answer: the database check, the provider's duplicate code, a provider
  // 200 with an empty identity list, and a real new account. All four must return ACCEPTED.
  const bodies = src.match(/body: \{ ok: true[^}]*\}|reply\(\{[^}]*\}, 200\)|body: ACCEPTED|reply\(ACCEPTED, 200\)/g) ?? [];
  assert.ok(bodies.length >= 4, `expected at least four success answers, found ${bodies.length}`);
  for (const body of bodies) {
    assert.ok(body.includes('ACCEPTED'), `a success answer does not use the shared body: ${body}`);
  }
});

test('the message that named an existing account is gone from the app, not just from the route', () => {
  const errors = read('app/lib/login-errors.ts');
  assert.doesNotMatch(errors, /email_exists/, 'no screen can name an existing account any more');
  assert.doesNotMatch(errors, /عليه حساب بالفعل/, 'the Arabic sentence that confirmed an account is gone');
  const login = read('app/sign-in/login.tsx');
  assert.doesNotMatch(login, /تم إرسال رسالة التأكيد/, 'the screen no longer promises a message that only a new address receives');
  assert.match(login, /لو الإيميل ده جديد/, 'the confirmation says what is true for both cases');
  assert.match(login, /لو الإيميل عليه حساب بالفعل/, 'and names sign-in and reset for the other one');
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
  const ok = src.lastIndexOf('return { status: 200, body: ACCEPTED };');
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
