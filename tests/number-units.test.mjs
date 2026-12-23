// A price must never break between the figure and its unit (2026-12-17): the 390 homepage hero ended a
// line at "500" with "ج.م" opening the next, which reads wrong in Arabic and is the first number a
// visitor sees. keepUnits joins every figure to its unit with a non-breaking space.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {keepUnits} from '../app/lib/number-text.ts';

const NBSP = '\u00a0';

test('a price and its currency stay on one line', () => {
  assert.equal(keepUnits('وبعدها من 500 ج.م في الشهر'), 'وبعدها من 500' + NBSP + 'ج.م في الشهر');
});

test('a percentage, a day count and a month count are joined too', () => {
  assert.equal(keepUnits('خصم 20 % على 30 يوم'), 'خصم 20' + NBSP + '% على 30' + NBSP + 'يوم');
});

test('a figure with thousands separators keeps them', () => {
  assert.equal(keepUnits('14,000 ج.م سنويًا'), '14,000' + NBSP + 'ج.م سنويًا');
});

test('English units are joined as well', () => {
  assert.equal(keepUnits('from 500 EGP a month'), 'from 500' + NBSP + 'EGP a month');
});

test('text with no unit is left exactly as it was', () => {
  const plain = 'اشتراكات وحضور وتحصيل ناديك في نظام واحد';
  assert.equal(keepUnits(plain), plain);
});

test('the homepage hero price line goes through it', () => {
  const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
  // The sentence lives in heroPriceLine; this guards the rule (the line goes through keepUnits),
  // so a change of wording cannot break it and a change of rule cannot pass.
  assert.match(site, /const heroPriceLine=t\(/, 'the hero price line is written once, as heroPriceLine');
  assert.match(site, /keepUnits\(heroPriceLine\)/, 'the hero price line must keep its units');
});

test('the public pricing line, the plan editor and the homepage answers keep their units too', () => {
  const files = {
    'app/pricing/pricing-site.tsx': /keepUnits\(yearly\?t\(/,
    'app/plan-editor.tsx': /const priceText=keepUnits\(/,
    // The price now comes from plan-catalogue.ts, so the line is a template literal: the
    // rule is still that the price is passed through keepUnits with its unit beside it.
    // The Arabic answer names the plan in Arabic now (23 December 2026), so the guard reads that name.
    'app/public-site.tsx': /keepUnits\(t\(['`]الأساسية/,
  };
  for (const [file, pattern] of Object.entries(files)) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.match(source, pattern, `${file} must join a price to its currency`);
  }
});

test('the features page keeps every figure with its unit too', () => {
  const features = readFileSync(new URL('../app/features/features-site.tsx', import.meta.url), 'utf8');
  assert.match(features, /const t=\(ar:string,english:string\)=>keepUnits\(en\?english:ar\)/, 'the features page t must keep its units');
  assert.equal(keepUnits('366 يومًا و50 ألف حدث'), '366' + NBSP + 'يومًا و50 ألف حدث');
  assert.equal(keepUnits('Try all of this for 30 days'), 'Try all of this for 30' + NBSP + 'days');
});
