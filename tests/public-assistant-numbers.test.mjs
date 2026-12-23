// Same rule on the public site assistant: the prices are computed in code from the catalogue the pricing
// page reads, and every figure in the answer is checked against them instead of trusted.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  SAFE_CATALOGUE_REPLY,
  allowedFigures,
  catalogueFallback,
  figuresIn,
  normalizeFigure,
  verifiedFigureReply,
} from '../app/lib/public-assistant.ts';

const route = readFileSync(new URL('../app/api/public-assistant/route.ts', import.meta.url), 'utf8');

const PLANS = [
  {name: 'Basic', monthlyMinor: 150000, annualMinor: 1500000, currency: 'EGP'},
  {name: 'Standard', monthlyMinor: 250000, annualMinor: 0, currency: 'EGP'},
];

test('the same figure reads the same in every format', () => {
  assert.equal(normalizeFigure('1,500'), '1500');
  assert.equal(normalizeFigure('1500'), '1500');
  assert.equal(normalizeFigure('١٥٠٠'), '1500');
  assert.equal(normalizeFigure('1,500.00'), '1500');
  assert.deepEqual(figuresIn('Basic is 1,500 EGP a month and 15,000 a year'), ['1500', '15000']);
});

test('the allowed figures are the published prices plus the published trial length', () => {
  const allowed = allowedFigures(PLANS);
  assert.equal(allowed.has('1500'), true);
  assert.equal(allowed.has('15000'), true);
  assert.equal(allowed.has('2500'), true);
  assert.equal(allowed.has('30'), true);
  assert.equal(allowed.has('1499'), false);
});

test('an answer with a published price passes, in any format', () => {
  for (const reply of ['Basic is 1,500 EGP per month.', 'Basic is 1500 EGP per month.', 'باقة Basic بـ ١٥٠٠ جنيه شهريًا.']) {
    const checked = verifiedFigureReply({reply, lang: 'en', plans: PLANS});
    assert.equal(checked.replaced, false, reply);
    assert.equal(checked.reply, reply);
  }
});

test('an answer with a number nobody published is replaced by the catalogue line', () => {
  const checked = verifiedFigureReply({reply: 'Basic is 1,499 EGP per month.', lang: 'en', plans: PLANS});
  assert.equal(checked.replaced, true);
  assert.equal(checked.failed, false);
  assert.match(checked.reply, /1,500 EGP per month/);
  assert.match(checked.reply, /2,500 EGP per month/);
  assert.doesNotMatch(checked.reply, /1,499/);
});

test('a rounded or abbreviated figure is not accepted as the published one', () => {
  for (const reply of ['Basic is about 1.5k EGP.', 'Basic is 1,5 EGP.', 'Basic is 2,000 EGP.']) {
    const checked = verifiedFigureReply({reply, lang: 'en', plans: PLANS});
    assert.equal(checked.replaced, true, reply);
  }
});

test('with no catalogue, any figure is replaced by a line that states none', () => {
  const checked = verifiedFigureReply({reply: 'Basic is 1,500 EGP per month.', lang: 'ar', plans: undefined});
  assert.equal(checked.replaced, true);
  assert.equal(checked.reply, SAFE_CATALOGUE_REPLY.ar);
  assert.deepEqual(figuresIn(checked.reply), []);
});

test('the check fails closed when the catalogue cannot be read', () => {
  const hostile = new Proxy([], {
    get() {
      throw new Error('catalogue exploded');
    },
  });
  const checked = verifiedFigureReply({reply: 'Basic is 1,500 EGP.', lang: 'en', plans: hostile});
  assert.equal(checked.replaced, true);
  assert.equal(checked.failed, true);
  assert.equal(checked.reply, SAFE_CATALOGUE_REPLY.en);
});

test('the catalogue line is built from the plans, not written by hand', () => {
  assert.match(catalogueFallback('en', PLANS), /Basic: 1,500 EGP per month · 15,000 EGP per year/);
  // Arabic prose names a plan in Arabic (23 December 2026): the pricing page beside it reads القياسية.
  assert.match(catalogueFallback('ar', PLANS), /القياسية: 2,500 ج.م شهريًا/);
  assert.equal(catalogueFallback('en', undefined), SAFE_CATALOGUE_REPLY.en);
});

test('the public route verifies the figure before it answers', () => {
  const plansAt = route.indexOf('const plans = await publishedPlans();');
  const verifyAt = route.indexOf('verifiedFigureReply({ reply: result.reply');
  const answerAt = route.indexOf('reply: localiseCurrency(localisePlanNames(verified.reply, lang), lang)');
  assert.ok(plansAt > 0 && verifyAt > plansAt, 'the catalogue is read before the check');
  assert.ok(answerAt > verifyAt, 'the reply is sent before the figure check runs');
});
