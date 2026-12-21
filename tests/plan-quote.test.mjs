import {test} from 'node:test';
import assert from 'node:assert/strict';
import {annualMonths, extraBranchesFor, quoteSubscription} from '../app/lib/plan-quote.ts';

// Ahmed approved 500 / 950 / 1,900 a month, a year at ten months, and 400 a month for
// a branch past the plan's count. These tests hold that arithmetic still.
const basic = {monthlyMinor: 50000, annualMinor: 500000, extraBranchMinor: 40000, includedBranches: 1};
const standard = {monthlyMinor: 95000, annualMinor: 950000, extraBranchMinor: 40000, includedBranches: 2};

test('a year is ten months of the monthly price', () => {
  assert.equal(annualMonths(basic), 10);
  assert.equal(annualMonths(standard), 10);
});

test('branches inside the plan cost nothing extra', () => {
  assert.equal(extraBranchesFor(2, 1), 0);
  assert.equal(extraBranchesFor(2, 2), 0);
  assert.deepEqual(quoteSubscription(standard, 'monthly', 2), {
    extraBranches: 0, baseMinor: 95000, extrasMinor: 0, totalMinor: 95000,
  });
});

test('one branch past the plan adds 400 a month', () => {
  assert.deepEqual(quoteSubscription(standard, 'monthly', 3), {
    extraBranches: 1, baseMinor: 95000, extrasMinor: 40000, totalMinor: 135000,
  });
});

test('the same branch on a yearly plan adds ten months of 400', () => {
  assert.deepEqual(quoteSubscription(standard, 'annual', 3), {
    extraBranches: 1, baseMinor: 950000, extrasMinor: 400000, totalMinor: 1350000,
  });
});

test('several extra branches multiply, and a missing extra-branch price charges nothing', () => {
  assert.equal(quoteSubscription(basic, 'monthly', 3).totalMinor, 50000 + 2 * 40000);
  assert.equal(quoteSubscription({...basic, extraBranchMinor: 0}, 'monthly', 4).totalMinor, 50000);
});

test('a branch count below the plan never goes negative', () => {
  assert.equal(extraBranchesFor(100, 3), 0);
  assert.equal(quoteSubscription({...basic, includedBranches: 100}, 'monthly', 3).extrasMinor, 0);
});
