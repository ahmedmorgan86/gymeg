import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fallbackPlans} from '../app/lib/public-plans.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('The public pricing page carries the published prices, limits and features',()=>{
  const basic=fallbackPlans.find(plan=>plan.id==='basic');
  const standard=fallbackPlans.find(plan=>plan.id==='standard');
  const pro=fallbackPlans.find(plan=>plan.id==='pro');
  assert.ok(basic&&standard&&pro,'the three plans must exist');
  assert.deepEqual([basic.monthlyMinor,standard.monthlyMinor,pro.monthlyMinor],[45000,99000,219000]);
  assert.deepEqual([basic.annualMinor,standard.annualMinor,pro.annualMinor],[450000,990000,2190000]);
  assert.deepEqual([basic.limits,standard.limits,pro.limits],[{branches:1,maxBranches:1,members:150,staff:5},{branches:2,maxBranches:4,members:600,staff:20},{branches:5,maxBranches:10,members:3000,staff:75}]);
  for(const plan of fallbackPlans){assert.equal(plan.features.sms,true,`SMS must be in ${plan.id}`);}
  // Basic sells no extra branch at all: its ceiling is one branch, so the catalogue gives it no
  // extra-branch price (plan-catalogue.ts). Standard and Pro each carry their own price.
  assert.equal(basic.extraBranchMinor,0,'basic sells no extra branch, so it has no extra-branch price');
  assert.equal(basic.limits.maxBranches,1,'basic ceiling is one branch; a higher ceiling would mean basic sells extra branches');
  assert.equal(standard.extraBranchMinor,40000,'standard extra branch must cost 400 a month');
  assert.equal(pro.extraBranchMinor,35000,'pro extra branch must cost 350 a month');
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
