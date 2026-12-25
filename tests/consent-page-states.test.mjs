import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const buttons = read('../app/consent/[token]/consent-buttons.tsx');
const card = read('../app/consent/[token]/consent-card.tsx');
const page = read('../app/consent/[token]/page.tsx');

// The defect: the page opened on the member's current answer, so a member in "no" - their own
// no, or one the club recorded for them - saw "we recorded your no" and no buttons at all. The
// only way back to yes was a staff switch, which is the club's word and not the member's.
test('both choices are on the screen whenever the link can still take an answer', () => {
  assert.doesNotMatch(buttons, /useState<'idle' \| 'busy' \| 'done-yes' \| 'done-no' \| 'failed'>\(current/);
  assert.doesNotMatch(buttons, /current === 'yes' \? 'done-yes'/);
  assert.match(buttons, /أيوه، موافق/);
  assert.match(buttons, /لأ، مش موافق/);
  // No answered state lives in the buttons any more. The card owns what an answered link shows, so a
  // press on this page and the reload of a used link cannot drift into two different screens
  // (23 December 2026).
  assert.doesNotMatch(buttons, /'done-yes'|'done-no'/);
  assert.doesNotMatch(buttons, /if \(spent\)/);
  assert.match(buttons, /onAnswered/);
});

test('a recorded answer says what it is, who recorded it and when', () => {
  assert.match(page, /byMember=\{memberOwnsAnswer\}/, 'who recorded it comes from one flag, the same one the confirmation reads');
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
  assert.match(card, /spent \? \(current === 'yes' \? 'yes' : 'no'\) : 'unanswered'/, 'a used link opens on its recorded answer');
  assert.match(card, /<ConsentConfirmation lang=\{lang\} yes=\{answer === 'yes'\} \/>/, 'and shows the confirmation');
  const confirmation = card.slice(card.indexOf('export function ConsentConfirmation'));
  assert.ok(confirmation.includes('شكرًا، سجّلنا موافقتك'), 'the yes confirmation is there');
  assert.ok(confirmation.includes('شكرًا، سجّلنا إنك مش عايز'), 'and the no confirmation');
  assert.ok(!confirmation.includes('أيوه، موافق') && !confirmation.includes('لأ، مش موافق'), 'no buttons in the answered state');
  // The link that answered shows the confirmation; every other superseded or revoked link is dead,
  // so an old link lying in a WhatsApp thread cannot show a member's name and answer (24 December).
  assert.match(page, /const spent = member\.consentNonce !== payload\.nonce;/);
  assert.match(page, /const answeredHere = spent && member\.consentAnsweredNonce === payload\.nonce;/);
  assert.match(page, /if \(spent && !answeredHere\) return <Dead \/>;/, 'a revoked or replaced link is dead');
  assert.match(page, /spent=\{confirmHere\}/, 'only the link that answered shows the confirmation alone');
  assert.match(page, /const memberOwnsAnswer = member\.whatsapp\?\.actor === 'member';/);
  assert.match(page, /const confirmHere = answeredHere && memberOwnsAnswer;/, 'and only when the answer on record is the member\'s own');
  // And a press that arrives anyway is answered with the member's own recorded answer, not a refusal.
  const route = read('../app/api/consent-link/route.ts');
  assert.match(route, /if \(member\.whatsapp\?\.at\) return reply\(\{ok: true, already: true, enabled: member\.whatsapp\.enabled === true, at: member\.whatsapp\.at\}\)/);
  assert.match(buttons, /data\.already \? data\.enabled === true : enabled/, 'the client reads that reply as a confirmation');
});

test('the answered state is the club name and the confirmation, nothing else', () => {
  // Ahmed, 23 December 2026, on the live accept: the buttons went but the question and the line about
  // the link expiring stayed above the thank-you, so the member read three things at once.
  const gate = card.indexOf("answer === 'unanswered' ?");
  assert.ok(gate > 0, 'the card branches on one answered flag');
  assert.ok(card.indexOf('<h1>{club}</h1>') < gate, 'the club name shows in both states');
  assert.ok(card.indexOf('styles.lead') > gate, 'the question only renders while the link can take an answer');
  // 24 December: the link does not expire (main's decision - the reception scenario needs it to work
  // any time, and an answered member must see their answer). The line now says exactly that, and it
  // still renders only while the link can take an answer.
  assert.ok(card.indexOf('اللينك ده مخصص للعضو اللي وصله بس، وبيفضل شغال') > gate, 'and so does the line about who the link is for and that it keeps working');
  assert.ok(card.indexOf('<ConsentConfirmation') > gate, 'the answered branch is the confirmation alone');
  // One flag for both ways in: the press and the reload of a used link.
  assert.match(card, /onAnswered=\{\(enabled\) => setAnswer\(enabled \? 'yes' : 'no'\)\}/);
});

test('a club-recorded answer goes back to the question, not the member\'s confirmation', () => {
  // The audit on 25 December: a member whose club recorded a no was shown «سجّلنا إنك مش عايز رسائل»
  // - their own words, which they never said - and no button, on the link in their hand. The
  // confirmation belongs to the member's own answer only; a club-recorded answer puts the question
  // and the two choices back, and the line above them already says who recorded what.
  assert.match(page, /const memberOwnsAnswer = member\.whatsapp\?\.actor === 'member';/);
  assert.match(page, /const confirmHere = answeredHere && memberOwnsAnswer;/);
  assert.match(page, /spent=\{confirmHere\}/);
  assert.match(page, /byMember=\{memberOwnsAnswer\}/);
  // A club-recorded answer is still not a dead link: the answered nonce keeps the page alive.
  assert.match(page, /if \(spent && !answeredHere\) return <Dead \/>;/);
  // And the route takes that press, because the member's own answer was never given.
  const route = read('../app/api/consent-link/route.ts');
  assert.match(route, /const answeredHere = member\.consentAnsweredNonce === payload\.nonce;/);
  assert.match(route, /if \(!answeredHere\) return reply\(\{error: 'unavailable'\}, 400\);/, 'a revoked link reveals nothing, not even the answer on record');
  assert.match(route, /if \(member\.whatsapp\?\.actor === 'member' \|\| !member\.whatsapp\?\.at\) \{/, 'and the answered link answers `already` unless the club recorded it');
});
