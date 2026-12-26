import {test} from 'node:test';import assert from 'node:assert/strict';
import {fallbackPlans} from '../app/lib/public-plans.ts';
import {planPriceText} from '../app/lib/plan-catalogue.ts';
import {readFileSync,readdirSync} from 'node:fs';

// A plan that cannot take a second branch has no extra-branch price to publish: a figure there is
// a number nobody can buy, and a checkout that quotes it promises a branch the server will refuse.
// The Basic ceiling is one branch, so its extra-branch price is zero; only the plans above it carry
// one, and only while their ceiling is above their included branches.
//
// The ceiling is `limits.branches` today. The plans patch introduces `maxBranches`; the assertions
// below use it when it is there and fall back to `limits.branches` when it is not, so this file is
// true on both trees instead of pinning one shape.
const ceiling=plan=>typeof plan.limits.maxBranches==='number'?plan.limits.maxBranches:plan.limits.branches;

test('only a plan that can take a second branch publishes an extra-branch price',()=>{
  const basic=fallbackPlans.find(plan=>plan.id==='basic');
  assert.ok(basic,'basic must exist');
  assert.equal(basic.limits.branches,1,'the Basic ceiling is one branch');
  if('maxBranches' in basic.limits)assert.equal(basic.limits.maxBranches,1,'the Basic ceiling stays one branch');
  assert.equal(basic.extraBranchMinor,0,'Basic cannot buy a second branch, so its extra-branch price is zero');
  for(const plan of fallbackPlans){
    if(plan.extraBranchMinor>0)assert.ok(ceiling(plan)>plan.limits.branches,`${plan.id} prices an extra branch, so its ceiling must be above its included branches`);
    if(ceiling(plan)===plan.limits.branches)assert.equal(plan.extraBranchMinor,0,`${plan.id} cannot take another branch, so it must not price one`);
  }
  assert.ok(fallbackPlans.some(plan=>plan.extraBranchMinor>0),'at least one plan must price an extra branch');
  // The catalogue now prices Basic's extra branch at zero, so the old shared constant reads '0'.
  // It is unused, and the risk is someone wiring it into copy: assert nothing prints it.
  const readers=readdirSync(new URL('../app',import.meta.url),{recursive:true}).filter(name=>/\.(ts|tsx)$/.test(name)).filter(name=>/planPriceText\.extraBranch|P\.extraBranch\b/.test(readFileSync(new URL('../app/'+name,import.meta.url),'utf8')));
  assert.deepEqual(readers,[],'no page may print the shared extra-branch figure');
  const standard=fallbackPlans.find(plan=>plan.id==='standard');
  assert.equal(planPriceText.extraBranch,String(Math.round(standard.extraBranchMinor/100)),'the shared extra-branch figure comes from a plan that can sell one, not from Basic');
});
