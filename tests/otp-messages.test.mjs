import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  otpErrorMessage,
  otpNetworkMessage,
  otpRetrySeconds,
  otpSendNotice,
  otpWaitText,
} from '../app/lib/otp-messages.ts';

// Every state the phone sign-in screen can land in must end in words a person
// can act on. The rate limit is the one that used to lie: it told people to wait
// a minute while the server was asking for fifteen.

test('the wait in a rate-limit answer is the server\'s wait, not a fixed minute', () => {
  const long = otpErrorMessage({status: 429, code: 'rate_limit', retryAfterSeconds: 900}, 'ar');
  assert.match(long, /15 دقائق/, long);
  assert.doesNotMatch(long, /استنى دقيقة و/, 'the old fixed minute must be gone');

  const short = otpErrorMessage({status: 429, code: 'rate_limit', retryAfterSeconds: 45}, 'en');
  assert.match(short, /45 seconds/, short);

  const english = otpErrorMessage({status: 429, code: 'rate_limit', retryAfterSeconds: 900}, 'en');
  assert.match(english, /15 minutes/, english);
});

test('a rate limit with no usable Retry-After still says something a person can act on', () => {
  for (const header of [null, '', 'soon', '0', '-5']) {
    assert.equal(otpRetrySeconds(header), null, String(header));
  }
  const text = otpErrorMessage({status: 429, code: 'rate_limit'}, 'ar');
  assert.match(text, /استنى شوية وجرب تاني/, text);
});

test('seconds under a minute and a half stay seconds, above it becomes minutes', () => {
  assert.equal(otpWaitText(30, 'ar'), '30 ثانية');
  assert.equal(otpWaitText(60, 'ar'), 'دقيقة');
  assert.equal(otpWaitText(120, 'ar'), 'دقيقتين');
  assert.equal(otpWaitText(900, 'ar'), '15 دقائق');
  assert.equal(otpWaitText(60, 'en'), '1 minute');
  assert.equal(otpWaitText(120, 'en'), '2 minutes');
});

test('an expired or wrong code, and a wrong number, each get their own line', () => {
  const expired = otpErrorMessage({status: 401, code: 'invalid_code'}, 'ar');
  assert.match(expired, /انتهت صلاحيته/);
  assert.match(expired, /اطلب كود جديد/);

  const phone = otpErrorMessage({status: 400, code: 'invalid_phone'}, 'ar');
  assert.match(phone, /01xxxxxxxxx/);
  assert.doesNotMatch(phone, /invalid_phone/, 'never the raw code');
});

test('a switched-off or unreachable code channel points at the two doors that still work', () => {
  for (const code of ['notEnabled', 'notSupported', 'connection']) {
    const text = otpErrorMessage({status: 503, code}, 'en');
    assert.match(text, /email and password/i, code);
    assert.match(text, /Google/, code);
  }
});

test('no state is wordless, and none of the words leak an internal code', () => {
  const inputs = [
    {status: 200},
    {status: 400, code: 'invalid'},
    {status: 401, code: 'invalid_code'},
    {status: 403, code: 'origin'},
    {status: 413},
    {status: 415},
    {status: 429, code: 'rate_limit', retryAfterSeconds: 900},
    {status: 500},
    {status: 503, code: 'connection'},
  ];
  for (const input of inputs) {
    for (const lang of ['ar', 'en']) {
      const text = otpErrorMessage(input, lang);
      assert.ok(text.trim().length > 10, `${JSON.stringify(input)} ${lang}`);
      assert.doesNotMatch(text, /invalid|rate_limit|notEnabled|notSupported|origin|Error|undefined/i, `${JSON.stringify(input)} ${lang}: ${text}`);
    }
  }
  assert.ok(otpNetworkMessage('ar').includes('النت'));
  assert.ok(otpSendNotice('en').includes('WhatsApp'));
});

test('the send notice never promises a code to a number that may not exist', () => {
  for (const lang of ['ar', 'en']) {
    const text = otpSendNotice(lang);
    assert.match(text, lang === 'ar' ? /لو الرقم ده متسجل/ : /If this number is registered/);
    assert.doesNotMatch(text, /تم إرسال الكود|code has been sent|sent to/i);
  }
});

test('the sign-in component shows those words instead of its own, and gives the request a deadline', async () => {
  const {readFileSync} = await import('node:fs');
  const source = readFileSync(new URL('../app/sign-in/phone-login.tsx', import.meta.url), 'utf8');
  assert.match(source, /from '\.\.\/lib\/otp-messages'/, 'the one place the words live');
  assert.match(source, /AbortSignal\.timeout\(OTP_REQUEST_TIMEOUT_MS\)/, 'a stalled connection must still end in words');
  assert.doesNotMatch(source, /استنى دقيقة وجرب تاني|Wait a minute and try again/, 'the fixed minute is gone');
  assert.doesNotMatch(source, /setError\(t\('تعذر الاتصال بالخادم\.'/, 'the network error comes from the shared words');
});
