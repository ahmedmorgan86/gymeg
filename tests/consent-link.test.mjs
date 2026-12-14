import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({
 resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
 load(url,c,n){return n(url,c);}
});
const {newConsentNonce, signConsentLink, verifyConsentLink, consentLinkPath} = await import('../app/lib/consent-link.ts');

const KEY = 'k'.repeat(40);
const payload = {owner: 'tenant-1', branch: 'main', member: 'member-1', nonce: newConsentNonce()};

test('a signed link round-trips and carries only the three identifiers and the nonce', () => {
  const token = signConsentLink(payload, KEY);
  assert.deepEqual(verifyConsentLink(token, KEY), payload);
  assert.ok(!token.includes('@'), 'no phone number or email rides in the link');
});

test('a changed body is refused', () => {
  const token = signConsentLink(payload, KEY);
  const [body, mac] = token.split('.');
  const other = Buffer.from(JSON.stringify({...payload, member: 'member-2'})).toString('base64url');
  assert.equal(verifyConsentLink(`${other}.${mac}`, KEY), null);
  assert.equal(verifyConsentLink(`${body}.${mac}`, KEY)?.member, 'member-1', 'the untouched token still verifies');
});

test('a changed signature, a different key and a malformed token are all refused', () => {
  const token = signConsentLink(payload, KEY);
  const [body, mac] = token.split('.');
  const flipped = mac.slice(0, -2) + (mac.slice(-2) === 'AA' ? 'BB' : 'AA');
  assert.equal(verifyConsentLink(`${body}.${flipped}`, KEY), null);
  assert.equal(verifyConsentLink(token, 'z'.repeat(40)), null);
  assert.equal(verifyConsentLink('', KEY), null);
  assert.equal(verifyConsentLink('nodot', KEY), null);
  assert.equal(verifyConsentLink(`${body}.${mac}`, KEY)?.nonce, payload.nonce);
});

test('a nonce that changed on the member record is what revokes an old link', () => {
  const oldToken = signConsentLink(payload, KEY);
  const current = {...payload, nonce: newConsentNonce()};
  const decoded = verifyConsentLink(oldToken, KEY);
  assert.equal(decoded?.nonce, payload.nonce);
  assert.notEqual(decoded?.nonce, current.nonce, 'the route compares these, so the old link stops matching');
});

test('a short or missing secret is refused rather than falling back to something guessable', () => {
  assert.throws(() => signConsentLink(payload, 'short'), /GYMEG_CONSENT_LINK_SECRET/);
  assert.throws(() => verifyConsentLink(signConsentLink(payload, KEY), ''), /GYMEG_CONSENT_LINK_SECRET/);
});

test('the path is a plain URL path with the token escaped', () => {
  assert.equal(consentLinkPath('a.b'), '/consent/a.b');
  assert.equal(consentLinkPath('a/b?c'), '/consent/a%2Fb%3Fc');
});

test('the manager keeps handing back the same link until it is revoked', () => {
  // The manager control shows a link and a QR once and then re-reads it; the token is
  // signed, not stored, so the same member and nonce must always produce the same string.
  assert.equal(signConsentLink(payload, KEY), signConsentLink(payload, KEY));
  const rotated = signConsentLink({...payload, nonce: newConsentNonce()}, KEY);
  assert.notEqual(rotated, signConsentLink(payload, KEY), 'revoking changes the link');
});

test('a token signed with a different secret does not verify', () => {
  const other = 'z'.repeat(40);
  assert.equal(verifyConsentLink(signConsentLink(payload, other), KEY), null);
});
