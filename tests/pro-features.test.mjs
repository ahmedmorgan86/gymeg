import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, planAllows, planFeatureSet, mergePlanFeatures} from '../app/lib/plan-flags.ts';

// Ahmed's decision (18 Dec): Pro has to sell something Standard does not, and the difference is
// consolidated reports across every branch, an activity-log export and priority support.
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const PRO_ONLY = ['allBranchReports', 'activityExport', 'prioritySupport'];

test('the three Pro features exist as plan flags', () => {
  for (const key of PRO_ONLY) assert.ok(PLAN_FEATURES.includes(key), `${key} is not a plan feature`);
});

test('a plan that predates the flags must state them, so the migration does, and nobody loses one by accident', () => {
  // Before 22 December the missing keys defaulted to true, which is how a plan row could keep a Pro
  // difference it never named. The rule is now the other way round: the keys are granted only when
  // stated, so 20261218190000 states them for basic, standard and pro, and 20261222234000 states the
  // three for platform-owner-free - the plan two live clubs run on.
  const stated = planFeatureSet({sms: true, pulse: true, gates: true, whatsappAutomation: true, allBranchReports: false, activityExport: false, prioritySupport: false});
  for (const key of PRO_ONLY) assert.equal(planAllows(stated, key), false, key + ' is not granted unless the plan says true');
  const owner = read('supabase/migrations/20261222234000_plan_features_never_empty.sql');
  for (const key of PRO_ONLY) assert.match(owner, new RegExp('"' + key + '":true'), key + ' is stated for platform-owner-free');
});

test('a lower plan that switches them off is refused them', () => {
  const standard = planFeatureSet({allBranchReports: false, activityExport: false, prioritySupport: false});
  for (const key of PRO_ONLY) assert.equal(planAllows(standard, key), false);
});

test('the migration switches them off on Basic and Standard and on for Pro', () => {
  const sql = read('supabase/migrations/20261218190000_pro_only_features.sql');
  assert.match(sql, /WHERE plan\.id IN \('basic','standard'\)/);
  assert.match(sql, /"allBranchReports":false/);
  assert.match(sql, /WHERE plan\.id = 'pro'/);
  assert.match(sql, /"allBranchReports":true/);
  // Idempotent: the guard compares the stored key, so re-running the migration changes nothing.
  assert.match(sql, /IS DISTINCT FROM 'false'/);
  assert.match(sql, /IS DISTINCT FROM 'true'/);
});

test('the plan editor no longer erases a Pro difference it did not send', () => {
  // Before 22 December the save wrote planFeatureSet(body.features) straight to the row, so the first
  // save of Basic or Standard from the platform panel set allBranchReports, activityExport and
  // prioritySupport back to true and undid the 18 December migration.
  const stored = planFeatureSet({allBranchReports: false, activityExport: false, prioritySupport: false});
  const merged = mergePlanFeatures(stored, planFeatureSet({pulse: true, gates: true}), ['pulse', 'gates']);
  for (const key of PRO_ONLY) assert.equal(planAllows(merged, key), false, key + ' survives a save that did not mention it');
  const commercial = read('app/lib/commercial.ts');
  assert.match(commercial, /mergePlanFeatures\(stored,submitted,sent\)/, 'the save merges the stored row under what the editor sent');
});
