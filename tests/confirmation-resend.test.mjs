// 24 December 2026: a confirmation link came back `otp_expired` six seconds after it landed
// (one attempt in three), and the sign-in screen answered with "the link is wrong or expired"
// and nothing else — a person standing at the door with no way in. These guards keep the way
// back in from being deleted in a later redesign. The cause is not proven here; this is the
// safety net, and the test says so.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('a resend route exists and sends a signup confirmation, never a guess', () => {
  assert.ok(existsSync(new URL('../app/api/register/resend/route.ts', import.meta.url)), 'the route exists');
  const route = read('app/api/register/resend/route.ts');
  assert.match(route, /resendConfirmation\(credentials\.email/, 'it resends to the address from the request');
  assert.match(route, /new URL\('\/auth\/callback', publicOrigin\(request\)\)\.href/, 'and points the link at the same callback as a fresh signup');
  assert.match(route, /consumeAuthRateLimit\('session:resend'/, 'it is rate-limited like every other auth write');
  assert.match(route, /sameOrigin\(request\)/, 'and refuses a foreign origin');
  // Existence is never revealed: only throttling and outages leave the success shape.
  assert.doesNotMatch(route, /email_exists|already|registered/i, 'the answer never says whether the address has an account');
  assert.match(route, /return reply\(\{ sent: true \}\)/, 'success is a plain "sent"');
});

test('the auth wrapper posts /resend with type signup', () => {
  const supabase = read('app/lib/supabase-server-auth.ts');
  assert.match(supabase, /async resendConfirmation\(email: string, redirectTo\?: string\)/);
  assert.match(supabase, /gotrue\(config, '\/resend'/, 'GoTrue\'s own resend endpoint');
  assert.match(supabase, /body: \{ type: 'signup', email, email_redirect_to: redirectTo \}/, 'the same link shape a signup sends');
  const firebase = read('app/lib/firebase-server-auth.ts');
  assert.match(firebase, /async resendConfirmation\(/, 'the other backend answers the same call instead of crashing on it');
});

test('the sign-in screen offers the way back in after a dead link', () => {
  const login = read('app/sign-in/login.tsx');
  assert.match(login, /includes\(initialError\)/, 'the button is there when /auth/callback sends the person back with the error');
  assert.match(login, /'confirmation','confirmation_same_browser','email_not_confirmed'/, 'for every shape a dead confirmation takes');
  assert.match(login, /if\(code==='email_not_confirmed'\)setConfirmNeeded\(true\)/, 'and after a sign-in attempt that says the address is unconfirmed');
  assert.match(login, /fetch\('\/api\/register\/resend'/, 'it posts the address to the resend route');
  assert.match(login, /new FormData\(form\)\.get\('email'\)/, 'taking the address the person already typed, not asking twice');
  assert.match(login, /أرسل لي رابط تأكيد آخر/, 'Arabic label');
  assert.match(login, /Send me a new confirmation link/, 'English label');
  assert.match(login, /data-resend/, 'a hook the screenshot and the guard share');
});
