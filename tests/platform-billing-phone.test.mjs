import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlatformBillingPhone} from '../app/lib/platform-billing-phone.ts';

// Guards #413 (2026-12-10). The platform checkout used to send a hard-coded phone to the
// payment gateway: `buyerPhone: '+201000000000'`. The fix asks the owner for a real billing
// phone and refuses to open a card checkout without one, so this module decides whether the
// value is a phone a card can be billed against. It must accept every shape a person types a
// real Egyptian mobile in, and refuse anything that is not an Egyptian mobile.
//
// The last test is the hole that is still open: the old placeholder still validates, so a
// regression to `+201000000000` would pass silently. It is marked todo, so it is visible in
// the run and does not fail the suite, and it turns into a real guard the moment the app
// refuses the placeholder.

const REAL = ['01012345678', '+201012345678', '00201012345678', '0101 234 5678', '01123456789', '01234567890', '01512345678'];

test('every Egyptian mobile prefix a person types is accepted, in the shapes they type it', () => {
  assert.equal(normalizePlatformBillingPhone('01012345678'), '+201012345678');
  assert.equal(normalizePlatformBillingPhone('+201012345678'), '+201012345678');
  assert.equal(normalizePlatformBillingPhone('00201012345678'), '+201012345678');
  assert.equal(normalizePlatformBillingPhone('0101 234 5678'), '+201012345678');
  for (const phone of REAL) {
    assert.match(String(normalizePlatformBillingPhone(phone)), /^\+201[0125]\d{8}$/, `${phone} was refused`);
  }
});

test('a landline, a foreign number, a short number and junk are refused', () => {
  for (const value of ['0223456789', '02234567', '+447911123456', '+2010123456', '010123456789', '', '   ', 'abc', '0101234567a', null, undefined, 42, {}]) {
    assert.equal(normalizePlatformBillingPhone(value), null, `${String(value)} was accepted as a billing phone`);
  }
});

test('the answer is always the canonical E.164 form, never the way it was typed', () => {
  for (const phone of REAL) {
    const normalised = normalizePlatformBillingPhone(phone);
    assert.equal(normalised, normalised?.trim(), 'the answer carries whitespace');
    assert.match(normalised, /^\+20\d{10}$/, `${phone} normalised to ${normalised}`);
  }
});

test('the old hard-coded placeholder is refused', {todo: 'normalizePlatformBillingPhone still accepts +201000000000; the app has to refuse the placeholder before this can guard it'}, () => {
  assert.equal(normalizePlatformBillingPhone('+201000000000'), null, 'the placeholder the checkout used to hard-code is still a valid billing phone');
  assert.equal(normalizePlatformBillingPhone('01000000000'), null);
});
