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
    if (url.endsWith('/app/lib/auth.ts')) return { format: 'module', shortCircuit: true, source: 'export const serverAuth=async()=>globalThis.__confirmAuth;' };
    return next(url, context);
  }
});

const {POST} = await import('../app/auth/confirm/verify/route.ts');
const {readFile} = await import('node:fs/promises');
const page = await readFile(new URL('../app/auth/confirm/page.tsx', import.meta.url), 'utf8');

const form = (fields) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return body;
};
const post = (fields, headers = {}) => POST(new Request('https://gym.example/auth/confirm/verify', {
  method: 'POST', body: form(fields), headers,
}));

beforeEach(() => {
  globalThis.__confirmAuth = {
    auth: {
      verifyEmailToken: async (tokenHash, type) => tokenHash === 'genuine-hash'
        ? {data: {session: {access_token: 'session'}}, error: null}
        : {data: {session: null}, error: {message: 'Invalid confirmation code', status: 400}},
      sessionCookieValue: () => 'gymos-session-value',
      // The old flow's exchange; the confirmation page must never call it.
      exchangeCodeForSession: async () => { throw new Error('the confirmation button must not use the PKCE exchange'); },
    },
  };
});

test('C1: a genuine token_hash confirms and lands signed-in on /clubs', async () => {
  const response = await post({token_hash: 'genuine-hash', type: 'signup'});
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://gym.example/clubs');
});

test('C1b: the confirmed session travels on the redirect, or /clubs would be signed out', async () => {
  const response = await post({token_hash: 'genuine-hash', type: 'signup'});
  assert.match(String(response.headers.get('set-cookie')), /gymos_session=gymos-session-value/);
});

test('C2: a spent or invalid token goes back to the page, never to a dead end', async () => {
  const response = await post({token_hash: 'burned-hash', type: 'signup'});
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://gym.example/auth/confirm?error=1');
});

test('C3: the English UI keeps its language on the failure redirect', async () => {
  const response = await post({token_hash: 'burned-hash', type: 'signup', lang: 'en'});
  assert.equal(response.headers.get('location'), 'https://gym.example/auth/confirm?error=1&lang=en');
});

test('C4: a recovery link lands on the new-password form', async () => {
  const response = await post({token_hash: 'genuine-hash', type: 'recovery'});
  assert.equal(response.headers.get('location'), 'https://gym.example/auth/action?mode=resetPassword');
});

test('C5: an unknown type or a missing token is refused before any verification', async () => {
  assert.equal((await post({token_hash: 'genuine-hash', type: 'admin'})).headers.get('location'), 'https://gym.example/auth/confirm?error=1');
  assert.equal((await post({type: 'signup'})).headers.get('location'), 'https://gym.example/auth/confirm?error=1');
});

test('C6: a form posted from another site cannot spend the link', async () => {
  const response = await post({token_hash: 'genuine-hash', type: 'signup'}, {origin: 'https://evil.example'});
  assert.equal(response.headers.get('location'), 'https://gym.example/auth/confirm?error=1');
});

test('C7: the page posts the token to our own endpoint and never to the auth server verify URL', () => {
  assert.match(page, /action="\/auth\/confirm\/verify"/);
  assert.match(page, /name="token_hash"/);
  assert.doesNotMatch(page, /auth\/v1\/verify/);
});

test('C8: the page offers a way out when the link has no token or is spent', () => {
  assert.match(page, /sign-in\?error=confirmation/);
  assert.match(page, /error\) === '1' \|\| !tokenHash/);
});
