// The password rule, and the sentence a person gets when it is not met.
//
// Why this file exists: the new-password form promised twelve characters, and a
// password one character short of that promise came back as "this link is
// invalid or expired" - the app blaming the emailed link for a password it had
// already decided was too short. Gymeg123456 is the exact password from the
// incident: eleven characters, letters and digits, refused with the link
// sentence. It must get the password sentence. Written 2026-12-16.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,export{}', shortCircuit: true };
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
  load(url, context, next) {
    if (url.endsWith('/app/lib/auth.ts')) return { format: 'module', shortCircuit: true, source: 'export const serverAuth=async()=>globalThis.__passwordAuth;' };
    if (url.endsWith('/app/lib/server-workspace.ts')) return { format: 'module', shortCircuit: true, source: 'export const sameOrigin=()=>true;' };
    if (url.endsWith('/app/lib/auth-rate-limit.ts')) return { format: 'module', shortCircuit: true, source: 'export const consumeAuthRateLimit=async()=>({allowed:true,outage:false,retryAfter:0});' };
    return next(url, context);
  }
});

const {PASSWORD_MIN_LENGTH, passwordRuleProblem, passwordRuleMessage, passwordServerRefusalMessage, passwordSubmitMessage} = await import('../app/lib/password-rule.ts');
const {POST} = await import('../app/api/password/route.ts');

const linkSentence = /الرابط غير صالح|link is invalid/;

beforeEach(() => {
  globalThis.__passwordAuth = {auth: {getUser: async () => ({data: {user: {id: 'u1', email: 'owner@example.com'}}, error: null}), updateUser: async () => ({data: {user: {id: 'u1'}}, error: null})}};
});

test('the rule is the twelve characters the form promises, and nothing invented on top', () => {
  assert.equal(passwordRuleProblem('Gymeg123456'), 'length', 'eleven characters is short of the promise');
  assert.equal(passwordRuleProblem('Gymeg1234567'), null, 'twelve letters and digits meets the rule the app states');
  assert.equal(passwordRuleProblem('x'.repeat(PASSWORD_MIN_LENGTH)), null);
  assert.equal(passwordRuleProblem('x'.repeat(129)), 'length');
  assert.equal(passwordRuleProblem(undefined), 'length');
});

test('a twelve-character password that is one short gets the password sentence, never the link sentence', () => {
  for (const ar of [true, false]) {
    const sentence = passwordSubmitMessage(400, 'password_rule', ar);
    assert.equal(sentence, passwordRuleMessage(ar));
    assert.doesNotMatch(sentence, linkSentence);
  }
});

test('the auth server refusing the password is a password sentence too, and a bad link keeps the link sentence', () => {
  assert.equal(passwordSubmitMessage(400, 'weak_password', true), passwordServerRefusalMessage(true));
  assert.doesNotMatch(passwordSubmitMessage(400, 'weak_password', true), linkSentence);
  assert.match(passwordSubmitMessage(400, 'invalid', true), linkSentence);
  assert.match(passwordSubmitMessage(400, undefined, false), linkSentence);
  assert.doesNotMatch(passwordSubmitMessage(429, undefined, true), linkSentence);
});

test('the API answers a too-short password as a password rule, not as an invalid request', async () => {
  let called = false;
  globalThis.__passwordAuth = {auth: {updateUser: async () => { called = true; return {data: {user: null}, error: null}; }}};
  const request = new Request('https://gymeg.com/api/password', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({action: 'update', password: 'Gymeg123456'}),
  });
  const response = await POST(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {error: 'password_rule'});
  assert.equal(called, false, 'a password the rule refuses never reaches the auth server');
});

test('a password the rule allows is sent, and the auth server refusing it for weakness is named as such', async () => {
  globalThis.__passwordAuth = {auth: {getUser: async () => ({data: {user: {id: 'u1', email: 'owner@example.com'}}, error: null}), updateUser: async () => ({data: {user: null}, error: {code: 'weak_password', status: 400}})}};
  const request = new Request('https://gymeg.com/api/password', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({action: 'update', password: 'Gymeg1234567'}),
  });
  const response = await POST(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {error: 'weak_password'});
});

test('the form and the sign-up card check the rule before they submit, and answer with the shared sentence', async () => {
  const {readFile} = await import('node:fs/promises');
  const handler = await readFile(new URL('../app/auth/action/handler.tsx', import.meta.url), 'utf8');
  const login = await readFile(new URL('../app/sign-in/login.tsx', import.meta.url), 'utf8');
  assert.match(handler, /passwordRuleProblem\(f\.get\('password'\)\)/, 'the reset form checks the rule itself');
  assert.match(handler, /passwordSubmitMessage\(r\.status,body\?\.error,ar\)/, 'a failed reset submit is answered by the shared sentence');
  assert.doesNotMatch(handler, /:invalidLink\}/, 'the link sentence is no longer the answer to every failed submit');
  // The card reads its fields through refs, so the value reaches the rule as passValue. What the
  // test guards is that the rule is checked in the card before submit and answered with the
  // shared sentence — not the variable the password happens to travel in.
  assert.match(login, /passwordRuleProblem\((data\.get\('password'\)|passValue)\)/, 'the sign-up card checks the rule itself');
});
