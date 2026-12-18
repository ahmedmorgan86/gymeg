import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, planAllows, planFeatureSet} from '../app/lib/plan-flags.ts';

// Ahmed's decision (18 Dec): Pro has to sell something Standard does not, and the difference is
// consolidated reports across every branch, an activity-log export and priority support.
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const PRO_ONLY = ['allBranchReports', 'activityExport', 'prioritySupport'];

test('the three Pro features exist as plan flags', () => {
  for (const key of PRO_ONLY) assert.ok(PLAN_FEATURES.includes(key), `${key} is not a plan feature`);
});

test('a plan that predates the flags keeps them, so no club loses anything', () => {
  const old = planFeatureSet({sms: true, pulse: true, gates: true, whatsappAutomation: true});
  for (const key of PRO_ONLY) assert.equal(planAllows(old, key), true);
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

