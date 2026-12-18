import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES, planFeatureSet, planAllows} from '../app/lib/plan-flags.ts';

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
