import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizePlatformBillingPhone} from '../app/lib/platform-billing-phone.ts';

// The billing number on a platform checkout is where a payment goes. A placeholder that looks
// like a mobile but belongs to nobody must be refused at the same door as a landline, or a
// checkout is created against a number no one will ever see.

test('a real Egyptian mobile is accepted in every shape a person types', () => {
  for (const input of ['+201012345678', '01012345678', '201012345678', '+20 101 234 5678', '٠١٠١٢٣٤٥٦٧٨']) {
    assert.equal(normalizePlatformBillingPhone(input), '+201012345678', `${input} should be accepted`);
  }
  for (const prefix of ['1', '2', '5']) {
    const number = `+201${prefix}12345678`;
    assert.equal(normalizePlatformBillingPhone(number), number, `${number} should be accepted`);
  }
});

test('the all-zero placeholder is refused, in every shape it can arrive in', () => {
  // This is the case the test track pinned as a todo: it used to come back as a valid number.
  assert.equal(normalizePlatformBillingPhone('+201000000000'), null, 'the documented placeholder is not a billing number');
  assert.equal(normalizePlatformBillingPhone('201000000000'), null, 'without the plus');
  assert.equal(normalizePlatformBillingPhone('01000000000'), null, 'as a local number');
  assert.equal(normalizePlatformBillingPhone('+20 100 000 0000'), null, 'with spaces');
  assert.equal(normalizePlatformBillingPhone('+201200000000'), null, 'any all-zero subscriber part, not only the 10 prefix');
  assert.equal(normalizePlatformBillingPhone('+201500000000'), null, 'and the 15 prefix');
});

test('a landline, a short number and junk are refused as before', () => {
  for (const input of ['+2031234567', '+20223456789', '12345', 'not a phone', '', '   ', null, undefined, 201012345678]) {
    assert.equal(normalizePlatformBillingPhone(input), null, `${String(input)} should be refused`);
  }
});

// Both places that take a billing number already turn null into the normal rejection, so the fix
// above reaches the person as a message and not a server error. This guards that wiring.
test('both callers turn a refused number into the normal message', () => {
  const route = readFileSync(new URL('../app/api/platform-checkout/route.ts', import.meta.url), 'utf8');
  assert.match(route, /invalidBillingPhone/, 'the checkout route must answer invalidBillingPhone, not a server error');
  const component = readFileSync(new URL('../app/platform-card-checkout.tsx', import.meta.url), 'utf8');
  assert.match(component, /if\(!phone\)\{setError\('invalidBillingPhone'\);return;\}/, 'the checkout form must show the invalid-number message before posting');
});
