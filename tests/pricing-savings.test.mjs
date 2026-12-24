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
  const expected={basic:100000,standard:190000,pro:380000};
  for(const id of ['basic','standard','pro']){
    const price=cataloguePrices[id];
    assert.equal(price.monthlyMinor*12-price.annualMinor,expected[id],`${id} saves ${expected[id]/100} EGP a year`);
  }
});

test('the page computes the saving instead of typing it',()=>{
  assert.match(page,/const savings=plan\.monthlyMinor\*12-plan\.annualMinor/,'saving is computed from the two prices');
  assert.match(page,/توفير \$\{money\(savings\)\}[\s\u00a0]ج\.م في السنة/,'the sentence carries the computed number');
  assert.doesNotMatch(page,/توفير 1,?000/,'no typed saving number');
  assert.doesNotMatch(page,/توفير 1,?900/,'no typed saving number');
  assert.doesNotMatch(page,/توفير 3,?800/,'no typed saving number');
});

test('the yearly total stays visible next to the saving',()=>{
  assert.match(page,/الإجمالي السنوي \$\{money\(plan\.annualMinor\)\}/);
});

test('the extra branch has one clear line under the plans, priced from the catalogue',()=>{
  assert.match(page,/كل فرع زيادة عن عدد فروع باقتك: \$\{money\(plans\[0\]\.extraBranchMinor\)\}/);
});

test('the page never invents a crossed-out price, a countdown or a scarcity claim',()=>{
  for(const banned of [/<s>/,/<del>/,/line-through/i,/آخر \d+ مقعد/,/ينتهي العرض/]) assert.doesNotMatch(page,banned);
});

test('the only gift on the page is the one the product delivers, and nothing is promised about installation or training',()=>{
  assert.match(page,/تحويل بيانات ناديك القديمة علينا — مجانًا مع أي باقة/);
  assert.doesNotMatch(page,/تركيب مجاني|تدريب مجاني|هدية التركيب|free installation|free training/i);
});
