/**
 * A revoked consent link is dead; the link the member just answered is not.
 *
 * Answering replaces the nonce that signed the link, so "the nonce moved on" used to mean two
 * different things: the member answered a moment ago, or the club revoked or reissued the link.
 * The page showed the confirmation for both, which left an old link - one still sitting in a
 * WhatsApp thread - showing a member's name and their answer to whoever found it (24 December).
 * The answering link is remembered by its own nonce, in the same write that records the answer, so
 * the person who just tapped keeps their confirmation and every other link is dead.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const answer = read('../app/api/consent-link/route.ts');
const revoke = read('../app/api/member-consent-link/route.ts');
const page = read('../app/consent/[token]/page.tsx');
const domain = read('../app/lib/domain.ts');

test('the member record can hold the nonce that was answered', () => {
  assert.match(domain, /consentNonce\?:string;consentAnsweredNonce\?:string;/, 'the field is on Member');
});

test('answering remembers its own link in the same write that records the answer', () => {
  const body = answer.slice(answer.indexOf('const next = structuredClone'));
  const answeredAt = body.indexOf('m.consentAnsweredNonce = payload.nonce;');
  const rotatedAt = body.indexOf('m.consentNonce = newConsentNonce();');
  const savedAt = body.indexOf('await persistSpace(');
  assert.ok(answeredAt > 0, 'the answering nonce is written');
  assert.ok(rotatedAt > answeredAt, 'and the rotation happens after it, in the same object');
  assert.ok(savedAt > rotatedAt, 'both are saved by the same persist call');
  assert.equal(body.split('await persistSpace(').length - 1, 1, 'exactly one write');
});

test('revoking forgets the answering link as well as the live one', () => {
  assert.match(revoke, /delete m\.consentNonce;/, 'the live link stops working');
  assert.match(revoke, /delete m\.consentAnsweredNonce;/, 'and the answered link stops showing the member');
});

test('the page reads: live, answered-here, or dead', () => {
  assert.match(page, /const spent = member\.consentNonce !== payload\.nonce;/);
  assert.match(page, /const answeredHere = spent && member\.consentAnsweredNonce === payload\.nonce;/);
  assert.match(page, /if \(spent && !answeredHere\) return <Dead \/>;/);
  assert.match(page, /spent=\{confirmHere\}/);
  assert.match(page, /const memberOwnsAnswer = member\.whatsapp\?\.actor === 'member';/);
  assert.doesNotMatch(page, /spent && !member\.whatsapp\?\.at/, 'an answered token is no longer enough on its own');
});
