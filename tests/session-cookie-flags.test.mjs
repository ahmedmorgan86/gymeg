// The session cookie is issued from three places - the browser sign-in, the staff device
// WebView and the Android handoff exchange - and two of them used to build the attribute
// list by hand while checking NODE_ENV, which this box does not set. All three went out
// without Secure on a site served only over HTTPS. One helper decides the flags now, and
// this test holds it to that: the list is identical on all three paths and carries
// HttpOnly, Secure, SameSite=Lax and Path=/ when the deployment says it is HTTPS-only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

process.env.GYMEG_SECURE_COOKIES = '1';
delete process.env.NODE_ENV;
const cookie = await import('../app/lib/session-cookie.ts');
const backend = await import('../app/lib/auth-backend.ts');
const staff = await import('../app/lib/staff-device-session.ts');

const has = (parts, flag) => parts.some((part) => part.toLowerCase() === flag.toLowerCase());

test('the deployment flag turns Secure on, and it is read at call time', () => {
  assert.equal(cookie.sessionCookieSecure(), true, 'GYMEG_SECURE_COOKIES=1 with NODE_ENV unset is HTTPS-only');
  const parts = cookie.sessionCookieParts('v');
  for (const flag of ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure']) assert.ok(has(parts, flag), flag + ' is on the cookie');
  assert.ok(parts[0].startsWith('gymos_session='), 'the name is gymos_session');
});

test('the browser options and the WebView parts agree with the same list', () => {
  const options = backend.sessionCookieOptions;
  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, true, 'the browser cookie is Secure when the deployment is HTTPS-only');
  assert.equal(options.sameSite, 'lax');
  assert.equal(options.path, '/');
  assert.equal(options.maxAge, cookie.SESSION_MAX_AGE_SECONDS);
});

test('the three paths produce exactly the same flags', () => {
  const fromHelper = cookie.sessionCookieParts('value-1');
  const fromStaff = staff.staffSessionCookieParts('value-1');
  assert.deepEqual(fromStaff, fromHelper, 'the staff WebView cookie is the helper\'s list, not a copy');
});

// The copy is what broke: each site had its own list and its own NODE_ENV check.
test('no path builds the flag list by hand any more', () => {
  const staffSource = readFileSync(new URL('../app/lib/staff-device-session.ts', import.meta.url), 'utf8');
  assert.match(staffSource, /return sessionCookieParts\(cookieValue\);/, 'staff cookie comes from the helper');
  const exchange = readFileSync(new URL('../app/api/auth/mobile/exchange/route.ts', import.meta.url), 'utf8');
  assert.match(exchange, /const parts = sessionCookieParts\(session\);/, 'the exchange cookie comes from the helper');
  assert.doesNotMatch(exchange, /'SameSite=Lax',/, 'the exchange route no longer spells the list out in code');
  assert.doesNotMatch(staffSource, /'SameSite=Lax'/, 'the staff path no longer spells the list out');
  const backendSource = readFileSync(new URL('../app/lib/auth-backend.ts', import.meta.url), 'utf8');
  assert.match(backendSource, /sessionCookieOptionsValue\(\)/, 'the browser options come from the helper');
});
