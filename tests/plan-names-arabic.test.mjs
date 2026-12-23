// 23 December 2026: the assistant answered «باقة Basic / Standard / Pro» while the pricing page beside
// it reads الأساسية / القياسية / الاحترافية. One plan, two names, in the same language.
//
// The prompt now carries the Arabic names and forbids the Latin ones in an Arabic answer; the answer is
// also checked rather than trusted, the way its figures are. English answers keep the Latin names.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPublicSystemPrompt, catalogueFallback, localiseCurrency, localisePlanNames, planCatalogue} from '../app/lib/public-assistant.ts';
import {planArabicName, planNameFor} from '../app/lib/plan-label.ts';
import {planLabel} from '../app/lib/licence-reminders.ts';

const plans = [
  {id: 'basic', name: 'Basic', nameAr: 'الأساسية', currency: 'EGP', monthlyMinor: 50000, annualMinor: 500000, extraBranchMinor: 40000, limits: {branches: 1, members: 150, staff: 5}, features: {}},
  {id: 'standard', name: 'Standard', nameAr: 'القياسية', currency: 'EGP', monthlyMinor: 95000, annualMinor: 950000, extraBranchMinor: 40000, limits: {branches: 2, members: 500, staff: 20}, features: {}},
  {id: 'pro', name: 'Pro', nameAr: 'الاحترافية', currency: 'EGP', monthlyMinor: 190000, annualMinor: 1900000, extraBranchMinor: 40000, limits: {branches: 100, members: 10000, staff: 1000}, features: {}},
];

test('the Arabic prompt names the plans in Arabic and forbids the Latin names', () => {
  const ar = buildPublicSystemPrompt('ar', plans);
  for (const name of ['الأساسية', 'القياسية', 'الاحترافية']) assert.ok(ar.includes(name), name + ' is in the prompt');
  // The one "Standard" left is the name of the language the answer is written in, not a plan.
  assert.doesNotMatch(ar.replace('Use simple Modern Standard Arabic', ''), /Basic|Standard|Pro/, 'no Latin plan name in the Arabic prompt');
  assert.match(ar, /Never write a Latin plan name in an Arabic answer/, 'and the rule says so');
});

test('the English prompt keeps the Latin names', () => {
  const en = buildPublicSystemPrompt('en', plans);
  assert.match(en, /- Basic: 500 EGP per month, or 5,000 EGP per year/);
  assert.doesNotMatch(en, /الأساسية/, 'no Arabic plan name in an English prompt');
});

test('the Arabic catalogue line is Arabic, with the same published figures', () => {
  const ar = planCatalogue(plans, 'ar');
  assert.match(ar, /- الأساسية: 500 ج.م شهريًا، أو 5,000 ج.م سنويًا/);
  assert.doesNotMatch(ar, /- Basic/, 'no Latin plan name in the Arabic catalogue');
});

test('an Arabic answer that says Basic comes out saying الأساسية', () => {
  const said = 'أرخص باقة هي Basic بـ500 ج.م شهريًا، وبعدها Standard بـ950 ج.م.';
  const out = localisePlanNames(said, 'ar');
  assert.equal(out, 'أرخص باقة هي الأساسية بـ500 ج.م شهريًا، وبعدها القياسية بـ950 ج.م.');
  assert.equal(localisePlanNames('باقة Basic مناسبة للفرع الواحد.', 'ar'), 'الباقة الأساسية مناسبة للفرع الواحد.');
  assert.equal(localisePlanNames('«Pro» هي الأكبر.', 'ar'), '«الاحترافية» هي الأكبر.');
});

test('an English answer is left alone, and so is a word that only contains a plan name', () => {
  assert.equal(localisePlanNames('The Basic plan is 500 EGP.', 'en'), 'The Basic plan is 500 EGP.');
  assert.equal(localisePlanNames('المشكلة في problem واحد', 'ar'), 'المشكلة في problem واحد');
});

test('the deterministic fallback names the plans in Arabic too', () => {
  assert.match(catalogueFallback('ar', plans), /^الأسعار المنشورة على صفحة الأسعار: الأساسية: 500 ج.م شهريًا/);
  assert.match(catalogueFallback('en', plans), /^The prices published on the pricing page: Basic: 500 EGP per month/);
});

test('one mapping, read by every Arabic surface', () => {
  assert.equal(planArabicName('basic', 'Basic'), 'الأساسية');
  assert.equal(planArabicName(undefined, 'Pro'), 'الاحترافية');
  assert.equal(planArabicName('custom', 'اتفاق مخصص'), 'اتفاق مخصص', 'an agreement keeps its own name');
  assert.equal(planNameFor(true, 'standard', 'Standard'), 'القياسية');
  assert.equal(planNameFor(false, 'standard', 'Standard'), 'Standard');
  assert.equal(planLabel('monthly', 'Basic'), 'الأساسية', 'the ending-licence message names it in Arabic');
  assert.equal(planLabel('trial', null), 'تجربة مجانية');
});

test('no Arabic sentence on a signed-in screen carries a Latin plan name', () => {
  const hub = readFileSync(new URL('../app/club-hub.tsx', import.meta.url), 'utf8');
  assert.match(hub, /<b>\{planNameFor\(ar,plan\.id,plan\.name\)\}<\/b>/, 'the plan list');
  assert.match(hub, /<b>\{planNameFor\(ar,planOffered\?\.id,planOffered\?\.name\)\}<\/b>/, 'the quote line');
  assert.doesNotMatch(hub, /<b>\{plan\.name\}<\/b>/, 'the stored name is not printed raw');
  const panel = readFileSync(new URL('../app/commercial-panel.tsx', import.meta.url), 'utf8');
  assert.match(panel, /بباقات الأساسية والقياسية والاحترافية المعلنة/);
  assert.doesNotMatch(panel, /بباقات ⁦Basic⁩/, 'the Latin names are out of the Arabic sentence');
  const route = readFileSync(new URL('../app/api/public-assistant/route.ts', import.meta.url), 'utf8');
  assert.match(route, /localisePlanNames\(verified\.reply, lang\)/, 'the answer is checked, not trusted');
});

test('the Arabic answer writes the currency the Arabic page writes: ج.م, never EGP', () => {
  const ar = buildPublicSystemPrompt('ar', plans);
  assert.match(ar, /Write the currency as ج\.م in an Arabic answer, never EGP/);
  assert.equal(localiseCurrency('الباقة الأساسية بـ500 EGP شهريًا أو 5,000 EGP سنويًا.', 'ar'), 'الباقة الأساسية بـ500 ج.م شهريًا أو 5,000 ج.م سنويًا.');
  assert.equal(localiseCurrency('بسعر 500 جنيه مصري شهريًا.', 'ar'), 'بسعر 500 ج.م شهريًا.');
  assert.equal(localiseCurrency('Basic is 500 EGP a month.', 'en'), 'Basic is 500 EGP a month.', 'an English answer keeps EGP');
  const route = readFileSync(new URL('../app/api/public-assistant/route.ts', import.meta.url), 'utf8');
  assert.match(route, /localiseCurrency\(localisePlanNames\(verified\.reply, lang\), lang\)/, 'the route applies both checks');
});
