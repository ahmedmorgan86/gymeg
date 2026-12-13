// The fallback catalogue is the price a visitor sees when the database cannot answer,
// so it must not drift away from what the owner actually publishes. This fails the
// build the moment the two disagree, which is the reminder to update both on purpose.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {fallbackPlans} = await import('../app/lib/public-plans.ts');
const snapshot = JSON.parse(readFileSync(new URL('./fixtures/published-plans.snapshot.json', import.meta.url), 'utf8'));

test('the fallback catalogue still matches the last known published prices', () => {
  const current = fallbackPlans.map(({id, name, currency, monthlyMinor, annualMinor}) => ({id, name, currency, monthlyMinor, annualMinor}));
  assert.deepEqual(
    current,
    snapshot.plans,
    'the fallback prices changed: update tests/fixtures/published-plans.snapshot.json in the same commit, and check the live /pricing page first',
  );
});

test('every fallback plan carries both a monthly and a yearly figure in one currency', () => {
  assert.equal(fallbackPlans.length, 3, 'the three published plans');
  for (const plan of fallbackPlans) {
    assert.ok(plan.monthlyMinor > 0, plan.id + ': a monthly price');
    assert.ok(plan.annualMinor > 0, plan.id + ': a yearly price');
    assert.equal(plan.currency, 'EGP', plan.id + ': the currency the page prints');
  }
});
