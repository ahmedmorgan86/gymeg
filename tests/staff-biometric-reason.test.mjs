import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../app/biometric-switch.tsx', import.meta.url), 'utf8');

// The shell answers 200 {"state":"off"} for every refusal, so a dead tap used to be
// indistinguishable from a cancelled fingerprint. Each case now says what it is.
test('a refused fingerprint enrolment names the reason instead of a generic retry', () => {
  assert.match(src, /status===401\)return t\('سجّل الدخول تاني\.','Sign in again\.'\)/, 'a missing session asks for a sign-in');
  assert.match(src, /status===403\)return t\('حسابك مش مسموح له يفعل البصمة في التطبيق ده\.'/, 'a refused authority names the account, not a retry');
  assert.match(src, /status===503\)return t\('غير متاح على السيرفر بعد\.'/, 'a server without a key says so');
  assert.match(src, /البصمة ما اتقبلتش/, 'an off answer after the prompt says the fingerprint was not accepted');
});

test('the bridge answer is recorded with its reason so it can be read from the app', () => {
  assert.match(src, /console\.info\('\[gymeg-biometric\] enable',\{status:response\.status,state:data\?\.state\?\?null,reason:/, 'the status, state and reason are logged');
  assert.match(src, /console\.info\('\[gymeg-biometric\] enable failed',\{error:String\(error\)\}\)/, 'a thrown call is logged too');
  assert.doesNotMatch(src, /token|deviceToken/, 'nothing secret may be logged');
});
