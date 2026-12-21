import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fallbackPlans} from '../app/lib/public-plans.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('The public pricing page carries the published prices, limits and features',()=>{
  const basic=fallbackPlans.find(plan=>plan.id==='basic');
  const standard=fallbackPlans.find(plan=>plan.id==='standard');
  const pro=fallbackPlans.find(plan=>plan.id==='pro');
  assert.ok(basic&&standard&&pro,'the three plans must exist');
  assert.deepEqual([basic.monthlyMinor,standard.monthlyMinor,pro.monthlyMinor],[50000,95000,190000]);
  assert.deepEqual([basic.annualMinor,standard.annualMinor,pro.annualMinor],[500000,950000,1900000]);
  assert.deepEqual([basic.limits,standard.limits,pro.limits],[{branches:1,members:150,staff:5},{branches:2,members:500,staff:20},{branches:100,members:10000,staff:1000}]);
  for(const plan of fallbackPlans){assert.equal(plan.features.sms,true,`SMS must be in ${plan.id}`);assert.equal(plan.extraBranchMinor,40000,`a branch past the plan must cost 400 a month on ${plan.id}`);}
  assert.equal(basic.features.pulse,false);
  assert.equal(basic.features.gates,false);
  assert.equal(standard.features.pulse,true);
  assert.equal(standard.features.gates,true);
  assert.equal(pro.features.whatsappAutomation,true);
});

test('Both pricing routes read the published catalogue and are indexable',()=>{
  for(const path of ['app/pricing/page.tsx','app/en/pricing/page.tsx']){
    assert.ok(existsSync(new URL('../'+path,import.meta.url)),`missing ${path}`);
    assert.match(read(path),/publishedPlans/,'the page must read the published plans');
    assert.match(read(path),/pricingMetadata/,'the page must carry its own metadata');
  }
  assert.match(read('app/lib/seo.ts'),/'\/pricing','\/en\/pricing'/,'both pricing paths must be public');
  assert.match(read('app/sitemap.ts'),/'\/pricing':\['\/pricing','\/en\/pricing'\]/,'the sitemap must pair the pricing routes');
  assert.match(read('app/public-site.tsx'),/en\/pricing/,'the homepage navigation must link to pricing');
});
