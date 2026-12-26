import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, planFeatureSet} from '../app/lib/plan-flags.ts';

// 25 December 2026: Ahmed put three Pro differences on the pricing page and asked for them to be
// enforced on the server. A flag with no caller is how the catalogue named three features nobody
// could use between 18 and 23 December, so each of these is asserted to have a check in the code
// that answers 403, not just a name in the list.
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const PRO_ONLY = ['allBranchReports', 'activityExport', 'customPermissions'];

test('the three Pro differences are plan flags', () => {
  for (const key of PRO_ONLY) assert.ok(PLAN_FEATURES.includes(key), `${key} is not a plan feature`);
});

test('priority support is not a flag: it is a service promise, not a switch', () => {
  assert.ok(!PLAN_FEATURES.includes('prioritySupport'));
});

test('a plan that does not grant them grants nothing', () => {
  const standard = planFeatureSet({sms: true, pulse: true, gates: true, whatsappAutomation: true});
  for (const key of PRO_ONLY) assert.equal(standard[key], false, key + ' is off unless the plan says true');
});

test('each one is enforced by a server check that answers 403', () => {
  const routes = {
    'app/api/reports/export/route.ts': 'allBranchReports',
    'app/api/activity/export/route.ts': 'activityExport',
    'app/api/workspace/route.ts': 'customPermissions',
  };
  for (const [file, feature] of Object.entries(routes)) {
    const source = read(file);
    assert.match(source, new RegExp("clubAllows\\([^)]*'" + feature + "'"), file + ' checks the plan');
    assert.match(source, /403/, file + ' answers 403 when the plan does not include it');
  }
});

test('the published catalogue sells them on Pro only', () => {
  const sql = read('supabase/migrations/20261225100000_plans_prices_2026_12_25.sql');
  for (const key of PRO_ONLY) assert.match(sql, new RegExp('"' + key + '":true'), key + ' is on for Pro');
  assert.equal((sql.match(/"allBranchReports":false/g)||[]).length, 2, 'Basic and Standard are both written false explicitly');
});
