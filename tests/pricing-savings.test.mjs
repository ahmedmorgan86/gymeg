import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {cataloguePrices} from '../app/lib/plan-catalogue.ts';
import {annualMonths} from '../app/lib/plan-quote.ts';

// The pricing page prints a saving per plan. It must be arithmetic on the two published prices - the monthly
// one and the yearly one - so a visitor can check it against the numbers on the same card, and it must equal
// the owner's rule: a year costs ten months.
const page=readFileSync(new URL('../app/pricing/pricing-site.tsx',import.meta.url),'utf8');

test('every plan sells a year for ten months',()=>{
  for(const id of ['basic','standard','pro']) assert.equal(annualMonths(cataloguePrices[id]),10,`${id} is ten months`);
});

test('the saving the page prints is twelve months minus the yearly price',()=>{
  const expected={basic:90000,standard:198000,pro:438000};
  for(const id of ['basic','standard','pro']){
    const price=cataloguePrices[id];
    assert.equal(price.monthlyMinor*12-price.annualMinor,expected[id],`${id} saves ${expected[id]/100} EGP a year`);
  }
});

// 25 December 2026: Ahmed asked for the yearly price once, under the monthly one, and for the
// second copy under the button ("توفير X — الإجمالي السنوي Y") to go. The saving is still named -
// "(وفّر شهرين)" - but it is not printed a second time as a figure.
test('the yearly price is printed once, under the monthly price, and names the discount',()=>{
  assert.match(page,/أو \$\{money\(plan\.annualMinor\)\}[\s\u00a0]ج\.م سنويًا \(وفّر شهرين\)/,'one yearly line, with the discount named');
  assert.doesNotMatch(page,/توفير \$\{money\(savings\)\}/,'the duplicate saving sentence is gone');
  assert.doesNotMatch(page,/الإجمالي السنوي \$\{money\(plan\.annualMinor\)\}/,'the yearly total is not printed twice');
});

test('the extra branch line is priced from the catalogue, names the ceiling, and Basic does not print it',()=>{
  assert.match(page,/إضافة فرع: \$\{money\(plan\.extraBranchMinor\)\}[\s\u00a0]ج\.م شهريًا \(حتى \$\{limitCount\(plan\.limits\.maxBranches\)\} فروع\)/,'the line carries the price and the ceiling');
  assert.match(page,/plan\.extraBranchMinor>0&&/,'the line is conditional, so a plan that sells no extra branch prints nothing');
  assert.doesNotMatch(page,/\b400\b|\b350\b/,'no typed extra-branch price');
});

test('the page never invents a crossed-out price, a countdown or a scarcity claim',()=>{
  for(const banned of [/<s>/,/<del>/,/line-through/i,/آخر \d+ مقعد/,/ينتهي العرض/]) assert.doesNotMatch(page,banned);
});

test('the only gift on the page is the one the product delivers, and nothing is promised about installation or training',()=>{
  assert.match(page,/تحويل بيانات ناديك القديمة علينا — مجانًا مع أي باقة/);
  assert.doesNotMatch(page,/تركيب مجاني|تدريب مجاني|هدية التركيب|free installation|free training/i);
});
