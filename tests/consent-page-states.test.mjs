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
