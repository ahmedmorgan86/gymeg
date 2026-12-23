import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, planFeatureSet} from '../app/lib/plan-flags.ts';

// Ahmed's decision (23 December 2026): the three "Pro differences" - allBranchReports,
// activityExport and prioritySupport - were never in the code. A catalogue must not name a feature
// nobody can use. They return with the change that enforces one, not before it.
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const DROPPED = ['allBranchReports', 'activityExport', 'prioritySupport'];

test('the three Pro-only names are not plan flags any more', () => {
  for (const key of DROPPED) assert.ok(!PLAN_FEATURES.includes(key), `${key} is still a plan feature`);
  assert.deepEqual([...PLAN_FEATURES].sort(), ['gates', 'pulse', 'sms', 'whatsappAutomation']);
});

test('a stored plan that still carries them grants nothing extra', () => {
  const stored = planFeatureSet({sms: true, pulse: true, gates: true, whatsappAutomation: true, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.deepEqual(stored, {pulse: true, whatsappAutomation: true, gates: true, sms: true});
  assert.equal(Object.keys(stored).length, 4, 'a key that is not a feature is not copied into the set');
});

test('the migration takes them off every stored plan and records the decision', () => {
  const sql = read('supabase/migrations/20261223120000_plan_features_drop_pro_only.sql');
  for (const key of DROPPED) assert.match(sql, new RegExp("'" + key + "'"), key + ' is dropped');
  assert.match(sql, /features = features -/, 'the keys are removed from the stored block');
  assert.match(sql, /revision = revision \+ 1/, 'a rewritten plan moves its revision');
  assert.match(sql, /never existed in the code/, 'the reason is written down where the change lives');
});
