// A consent record that only says "true" cannot answer the two questions that matter later:
// what was the member promised, and through which door did the answer come. These assertions
// pin the record, the single source of the sentence, and the batch's two hard limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONSENT_TEXT_VERSION, consentText} from '../app/lib/whatsapp-consent-text.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the consent sentence has one home, a version, and both languages', () => {
  assert.match(CONSENT_TEXT_VERSION, /^v\d+$/);
  const ar = consentText('ar', 'أحمد', 'نادي');
  const en = consentText('en', 'Ahmed', 'Club');
  assert.ok(ar.includes('أحمد') && ar.includes('نادي') && ar.includes('واتساب'));
  assert.ok(en.includes('Ahmed') && en.includes('Club') && en.includes('WhatsApp'));
  // The card the member sees must render the shared sentence, not its own copy of it. It lives in
  // consent-card.tsx since 21 Dec, when the page was split so the browser suite could render the
  // real card in every state without a token or a database.
  const card = read('app/consent/[token]/consent-card.tsx');
  assert.ok(card.includes('consentText('), 'the card renders the shared sentence');
  assert.ok(!card.includes('do you want to receive WhatsApp messages from ${club}'), 'the card does not keep a second copy');
  const page = read('app/consent/[token]/page.tsx');
  assert.ok(!page.includes('consentText('), 'the page itself no longer carries the sentence');
});

test('every door records what was agreed to, not only that it was', () => {
  const route = read('app/api/consent-link/route.ts');
  assert.ok(route.includes("method: 'page'"), 'the reception page marks its door');
  assert.ok(route.includes('text: agreed') && route.includes('textVersion: CONSENT_TEXT_VERSION') && route.includes('textHash: consentTextHash(agreed)'), 'the page stores the sentence, its version and its digest');
  assert.ok(route.includes('phone: member.phone'), 'the number the member held at that moment is recorded');
  const memberRoute = read('app/api/member-whatsapp/route.ts');
  assert.ok(memberRoute.includes("method:'app'") && memberRoute.includes('textHash:consentTextHash(agreed)'), 'the member app records the same facts');
  const domain = read('app/lib/domain.ts');
  assert.ok(domain.includes('method:"staff"') && domain.includes('textVersion:CONSENT_TEXT_VERSION'), 'a yes typed by staff is marked as such and carries the sentence');
  // The domain module is bundled in the browser, so it must not reach for node:crypto.
  assert.ok(!domain.includes('node:crypto'), 'the domain stays free of node built-ins');
});

test('a batch asks only the members who never answered, within two limits', () => {
  const route = read('app/api/whatsapp-consent-requests/route.ts');
  assert.ok(route.includes("optInStateOf(m) === 'never'"), 'only the never-answered members are asked');
  assert.ok(route.includes('BATCH_MAX = 50') && route.includes('DAILY_MAX = 300'), 'both limits are named');
  assert.ok(route.includes('dailyCap') && route.includes('429'), 'the daily limit answers with a reason instead of sending');
  assert.ok(route.includes("kind: 'member.whatsapp.consent.requested'"), 'each request is recorded per member');
  assert.ok(route.includes('if (!m.consentNonce) m.consentNonce = newConsentNonce();'), 'a link already issued is reused, not replaced');
});
