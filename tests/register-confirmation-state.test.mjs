// 23 December 2026: a signup answered 200 with no confirmation mail sent, the screen said
// «تم إرسال رسالة التأكيد», and the account could not sign in (`email_not_confirmed`). The screen
// must say only what the provider said, so the reply carries the provider's own answer.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the register route reports what the provider said about the confirmation mail', () => {
  const route = read('app/api/register/route.ts');
  assert.match(route, /confirmation_sent_at/, 'the provider field that means "sent" is read');
  assert.match(route, /const confirmation = providerUser\?\.confirmation_sent_at \? 'sent' : providerUser\?\.email_confirmed_at \? 'not-needed' : providerUser \? 'requested' : 'unknown';/);
  assert.match(route, /body: \{ ok: true, confirmation \}/, 'the state travels with the answer');
  assert.match(route, /\[register\] confirmation/, 'and is logged with codes only, never the address');
});

test('the screen never promises a confirmation it does not know was sent', () => {
  const client = read('app/lib/auth-client.ts');
  assert.match(client, /confirmation: typeof result\.confirmation === 'string' \? result\.confirmation : 'unknown'/);
  const login = read('app/sign-in/login.tsx');
  assert.match(login, /\(result\.data as \{confirmation\?:string\}\)\.confirmation==='sent'\?/, 'the "sent" sentence is behind the flag');
  assert.doesNotMatch(login, /مش متأكدين إن رسالة التأكيد اتبعتت/, 'and no line doubts a mail the provider did send');
  assert.match(login, /لو رسالة التأكيد مجتش في كام دقيقة/, 'the fallback tells the person what to do instead of what we do not know');
  assert.match(login, /If the confirmation email has not arrived in a few minutes/, 'in English too');
  // The old unconditional sentence must not be the fallback any more: it may only appear on the
  // 'sent' branch, which the assertion above pins.
  const unconditional = login.match(/else if\(signup&&!result\.data\.session\)\{setConfirmation\(t\('تم إرسال رسالة التأكيد/g);
  assert.equal(unconditional, null, 'the sentence is no longer the first thing the branch does');
  // The sign-in path does not carry the flag, so the branch reads it defensively instead of assuming it.
  assert.match(login, /as \{confirmation\?:string\}/, 'the flag is read without widening the sign-in type');
});
