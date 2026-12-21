/**
 * The /clubs subscription screen crashed on a render error on 21 December. The cause was a label
 * reading `plan.limits.branches` straight from a plan row that can be saved without limits. These
 * checks pin the label to a number for every shape a row can have, so the screen cannot die on it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { planBranches } = await import('../app/lib/plan-label.ts');

test('a plan with limits shows its branch count', () => {
  assert.equal(planBranches({ limits: { branches: 3 } }), 3);
});

test('a plan saved without limits shows 0 branches instead of throwing', () => {
  assert.equal(planBranches({ limits: null }), 0);
  assert.equal(planBranches({}), 0);
  assert.equal(planBranches(null), 0);
  assert.equal(planBranches(undefined), 0);
});

test('a malformed count never reaches the sentence as NaN', () => {
  assert.equal(planBranches({ limits: { branches: '2' } }), 2);
  assert.equal(planBranches({ limits: { branches: -4 } }), 0);
  assert.equal(planBranches({ limits: { branches: 'many' } }), 0);
});

test('the subscription screen reads the count through this function, not from the row', () => {
  const source = readFileSync(new URL('../app/club-hub.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /plan\.limits\.branches/, 'the unguarded read must not come back');
  assert.match(source, /planBranches\(plan\)/, 'the label goes through the guarded helper');
});
