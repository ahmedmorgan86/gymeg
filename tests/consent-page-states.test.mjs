import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const buttons = read('../app/consent/[token]/consent-buttons.tsx');
const page = read('../app/consent/[token]/page.tsx');

// The defect: the page opened on the member's current answer, so a member in "no" - their own
// no, or one the club recorded for them - saw "we recorded your no" and no buttons at all. The
// only way back to yes was a staff switch, which is the club's word and not the member's.
test('both choices are on the screen in every state, including a recorded no', () => {
  assert.doesNotMatch(buttons, /useState<'idle' \| 'busy' \| 'done-yes' \| 'done-no' \| 'failed'>\(current/);
  assert.doesNotMatch(buttons, /current === 'yes' \? 'done-yes'/);
  assert.match(buttons, /أيوه، موافق/);
  assert.match(buttons, /لأ، مش موافق/);
  // The only early return is the answer the member just gave on this page, not one from before.
  const earlyReturns = buttons.match(/if \(state === 'done-yes' \|\| state === 'done-no'\)/g) ?? [];
  assert.equal(earlyReturns.length, 1);
});

test('a recorded answer says what it is, who recorded it and when', () => {
  assert.match(page, /byMember=\{member\.whatsapp\?\.actor === 'member'\}/);
  assert.match(page, /answeredAt=\{member\.whatsapp\?\.at \?\? ''\}/);
  assert.match(buttons, /إجابتك المسجّلة/);
  assert.match(buttons, /النادي سجّل إجابة/);
  assert.match(buttons, /not your own/);
});

test('never stays never until the member answers', () => {
  // Nothing is written to the record on page load: the only write is the member's own POST.
  assert.doesNotMatch(page, /persistSpace|consentNonce =|whatsapp =/);
  assert.match(page, /member\.whatsapp\?\.enabled === true \? 'yes' : member\.whatsapp\?\.enabled === false \? 'no' : 'never'/);
});

test('the member path and the staff path stay two different facts', () => {
  const route = read('../app/api/consent-link/route.ts');
  const domain = read('../app/lib/domain.ts');
  assert.match(route, /actor: 'member'/);
  assert.match(route, /method: 'page'/);
  assert.match(domain, /m\.whatsapp=\{enabled:op\.enabled,at:now,actor,method:"staff"/);
});

test('a used link shows the confirmation alone, and never calls itself invalid', () => {
  // The audit on 23 December: after an accept the page kept the question and the two buttons under
  // the thank-you, so a member reading "we recorded your yes" was invited to press again - and the
  // second press came back as «اللينك ده مش صالح», which is the wrong thing to tell the person who
  // just used it. A used link now renders the answer that is on record and nothing to press.
  assert.match(buttons, /if \(spent\) \{/, 'the spent state is handled first');
  const spentBlock = buttons.slice(buttons.indexOf('if (spent) {'), buttons.indexOf("if (state === 'done-yes'"));
  assert.ok(spentBlock.includes('شكرًا، سجّلنا موافقتك'), 'the yes confirmation is in the spent state');
  assert.ok(spentBlock.includes('شكرًا، سجّلنا إنك مش عايز'), 'and the no confirmation');
  assert.ok(!spentBlock.includes('أيوه، موافق') && !spentBlock.includes('لأ، مش موافق'), 'no buttons in the spent state');
  // The page only treats a used token as dead when there is no answer behind it.
  assert.match(page, /const spent = member\.consentNonce !== payload\.nonce;/);
  assert.match(page, /if \(spent && !member\.whatsapp\?\.at\) return <Dead \/>;/, 'a stale token with no answer is still dead');
  assert.match(page, /spent=\{spent\}/, 'the card is told, so the buttons can go');
  // And a press that arrives anyway is answered with the member's own recorded answer, not a refusal.
  const route = read('../app/api/consent-link/route.ts');
  assert.match(route, /if \(member\.whatsapp\?\.at\) return reply\(\{ok: true, already: true, enabled: member\.whatsapp\.enabled === true, at: member\.whatsapp\.at\}\)/);
  assert.match(buttons, /data\.already \? \(data\.enabled \? 'done-yes' : 'done-no'\)/, 'the client reads that reply as a confirmation');
});
