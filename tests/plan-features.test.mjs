import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, NO_FEATURES, planFeatureSet, planAllows, mergePlanFeatures} from '../app/lib/plan-flags.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('a plan that says nothing keeps every feature, and an explicit false takes one away', () => {
  assert.deepEqual(planFeatureSet(undefined), {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.deepEqual(planFeatureSet(null), {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.deepEqual(planFeatureSet([]), {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true, activityExport: true, prioritySupport: true});
  const basic = planFeatureSet({sms: true, pulse: false, gates: false, whatsappAutomation: false, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.deepEqual(basic, {sms: true, pulse: false, gates: false, whatsappAutomation: false, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.equal(planAllows(basic, 'sms'), true);
  assert.equal(planAllows(basic, 'pulse'), false);
  assert.deepEqual(planFeatureSet({sms: 'yes', gates: 0}), {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true, activityExport: true, prioritySupport: true});
  assert.deepEqual([...PLAN_FEATURES].sort(), ['activityExport', 'allBranchReports', 'gates', 'prioritySupport', 'pulse', 'sms', 'whatsappAutomation']);
});

test('every gated server route refuses a feature the plan does not include', () => {
  const routes = {
    'app/api/sms-dispatch/route.ts': 'sms',
    'app/api/workspace/route.ts': 'pulse',
    'app/api/invoices/send/route.ts': 'whatsappAutomation',
    'app/api/whatsapp/segment/route.ts': 'whatsappAutomation',
    'app/api/device-events/route.ts': 'gates',
    'app/api/adms/[token]/iclock/cdata/route.ts': 'gates',
  };
  for (const [file, feature] of Object.entries(routes)) {
    const source = read(file);
    assert.match(source, new RegExp("clubAllows\\([^)]*'" + feature + "'"), file + ' checks the plan');
    assert.match(source, /403/, file + ' answers 403 when the plan does not include it');
  }
  // The WhatsApp sender is a library, not a route: it stops the run instead of answering 403.
  const sender = read('app/lib/whatsapp-server.ts');
  assert.match(sender, /clubAllows\(owner, 'whatsappAutomation'\)/, 'the sender checks the plan');
  assert.match(sender, /reason: 'plan'/, 'a plan without automation sends nothing and says why');
});

test('the SMS send button locks with an upgrade path instead of failing after the click', () => {
  const page = read('app/engagement-page.tsx');
  assert.match(page, /smsLocked/, 'the page knows the plan');
  assert.match(page, /disabled aria-describedby="sms-plan-note"/, 'the locked button is disabled, not hidden');
  assert.match(page, /href="\/clubs"/, 'the lock points at the place a club upgrades');
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /smsLocked=\{!plan\.sms\}/, 'the plan decides the lock');
});

test('changing what a plan includes is written to the platform audit with before and after', () => {
  const source = read('app/lib/commercial.ts');
  assert.match(source, /const before=\(await client\.query\('SELECT features,limits/, 'the previous plan row is read before the write');
  assert.match(source, /'plan\.saved',\{id,features:\{before:beforeFeatures,after:features\},changedFeatures/, 'the audit carries both sides and what changed');
  assert.match(source, /PLAN_FEATURES\.filter/, 'only real features are reported as changed');
});

test('a plan that cannot be read entitles a club to nothing, and says so', () => {
  // Fail closed: a missing plan row, a NULL features block and a read that threw all used to return
  // every feature on. That handed the whole matrix to every custom, legacy and platform-owner club,
  // including the two live ones. The fallback is now the empty set, and every key of it is false.
  for (const key of PLAN_FEATURES) assert.equal(NO_FEATURES[key], false, `${key} is not off in NO_FEATURES`);
  const source = read('app/lib/plan-features.ts');
  assert.match(source, /'no-plan'\);return \{features:\{\.\.\.NO_FEATURES\}/, 'a missing plan falls back to NO_FEATURES');
  assert.match(source, /'unreadable'\);return \{features:\{\.\.\.NO_FEATURES\}/, 'a failed read falls back to NO_FEATURES');
  assert.doesNotMatch(source, /features:\{\.\.\.allOn\},source:'(no-plan|unreadable)'/, 'no fallback returns all-on any more');
  // Commercial mode off is a different thing: it keeps the legacy clubs exactly as they were.
  assert.match(source, /!=='1'\)return \{features:\{\.\.\.allOn\},source:'commercial-off'\}/, 'commercial mode off still keeps everything on');
});

test('the three plans that carry no features block are filled in the same change that fails closed', () => {
  const sql = read('supabase/migrations/20261222230000_plan_features_fail_closed.sql');
  assert.match(sql, /WHERE id IN \('custom','legacy','platform-owner-free'\)/, 'the three plans are named');
  for (const key of ['pulse', 'whatsappAutomation', 'gates', 'sms']) assert.match(sql, new RegExp('"' + key + '":true'), key + ' stays on for them');
  assert.match(sql, /RAISE EXCEPTION 'plan features are missing or off for/, 'the deploy stops if a row is still unfilled');
});

test('a save from the plan editor keeps every key the editor did not send', () => {
  // The editor sends four keys; planFeatureSet starts from all-on. Writing the submitted block
  // straight to the row turned the three Pro differences back on for Basic and Standard.
  const stored = planFeatureSet({pulse: true, whatsappAutomation: true, gates: false, sms: true, allBranchReports: false, activityExport: false, prioritySupport: false});
  const submitted = planFeatureSet({pulse: true, whatsappAutomation: true, gates: false, sms: true});
  const merged = mergePlanFeatures(stored, submitted, Object.keys({pulse: true, whatsappAutomation: true, gates: false, sms: true}));
  for (const key of ['allBranchReports', 'activityExport', 'prioritySupport']) assert.equal(merged[key], false, key + ' is not turned back on by a save that never mentioned it');
  assert.equal(merged.gates, false, 'a key the editor did send is taken as given');
  const fresh = mergePlanFeatures(null, submitted, ['pulse']);
  assert.equal(fresh.allBranchReports, true, 'a plan with nothing stored keeps the all-on default it had');
});
