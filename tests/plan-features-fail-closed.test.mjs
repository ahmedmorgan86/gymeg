// A licence nobody can read is not a licence for everything.
//
// Measured on 2026-12-22: a missing plan row, or a plan whose features column is NULL, made
// every premium feature true, with only a log line to say so. The custom and legacy plans both
// carry NULL today, so every club on them - Husam's included - had Pulse, automated WhatsApp
// and gates at no cost. This test holds the resolution to the opposite: a missing row or a NULL
// block gets the lowest plan's set, the log names the club and the plan, and an explicit plan
// still gets exactly what it declares.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
  load(url, context, next) {
    if (url.endsWith('/app/lib/database.ts')) {
      return {format: 'module', shortCircuit: true, source: `
        export const db={prepare:()=>({bind:()=>({first:async()=>globalThis.__planRow})})};
        export const getPool=()=>({query:async()=>({rows:[]})});
      `};
    }
    return next(url, context);
  },
});

process.env.GYMOS_COMMERCIAL = '1';
const {clubFeatureAudit, clubAllows} = await import('../app/lib/plan-features.ts');

const warnings = [];
const realWarn = console.warn;
console.warn = (line) => { warnings.push(String(line)); };

const audit = async (row) => {
  globalThis.__planRow = row;
  warnings.length = 0;
  return clubFeatureAudit('club-under-test');
};

test('a club whose plan row is deleted gets the lowest plan, not everything', async () => {
  const {features, source} = await audit(undefined);
  assert.equal(source, 'no-plan');
  assert.equal(features.pulse, false, 'Pulse is a premium module');
  assert.equal(features.whatsappAutomation, false, 'automated WhatsApp is a premium module');
  assert.equal(features.gates, false, 'gates are a premium module');
  assert.equal(features.sms, true, 'SMS stays: it is on the lowest plan');
  assert.match(warnings[0] ?? '', /\[plan-fallback\].*owner=club-under-test.*plan=none.*source=no-plan/, 'the log names the club and says no plan');
});

test('a club whose plan features are NULL gets the lowest plan too', async () => {
  const {features, source} = await audit({plan_id: 'custom', features: null});
  assert.equal(source, 'no-plan');
  assert.equal(features.pulse, false);
  assert.equal(features.whatsappAutomation, false);
  assert.equal(features.gates, false);
  assert.equal(features.sms, true);
  assert.match(warnings[0] ?? '', /owner=club-under-test plan=custom/, 'the log names the plan that caused the fallback');
});

test('the same answers come through the per-feature check the routes use', async () => {
  globalThis.__planRow = {plan_id: 'legacy', features: null};
  assert.equal(await clubAllows('club-under-test', 'pulse'), false);
  assert.equal(await clubAllows('club-under-test', 'whatsappAutomation'), false);
  assert.equal(await clubAllows('club-under-test', 'gates'), false);
  assert.equal(await clubAllows('club-under-test', 'sms'), true);
});

test('a plan that declares its flags keeps exactly those flags', async () => {
  const {features, source} = await audit({plan_id: 'platform-owner-free', features: {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true, activityExport: true, prioritySupport: true}});
  assert.equal(source, 'ok');
  for (const key of ['pulse', 'whatsappAutomation', 'gates', 'sms', 'allBranchReports', 'activityExport', 'prioritySupport']) assert.equal(features[key], true, key + ' stays on for the plan that sets it');
  assert.equal(warnings.length, 0, 'no fallback is logged when the plan is readable');
});

test('the published plans keep their own sets', async () => {
  const basic = await audit({plan_id: 'basic', features: {pulse: false, whatsappAutomation: false, gates: false, sms: true}});
  assert.equal(basic.features.pulse, false);
  assert.equal(basic.features.sms, true);
  const pro = await audit({plan_id: 'pro', features: {pulse: true, whatsappAutomation: true, gates: true, sms: true, allBranchReports: true}});
  assert.equal(pro.features.pulse, true);
  assert.equal(pro.features.allBranchReports, true);
});

test('commercial mode off still means everything on', async () => {
  process.env.GYMOS_COMMERCIAL = '0';
  const {features, source} = await audit(undefined);
  assert.equal(source, 'commercial-off');
  assert.equal(features.pulse, true, 'a deployment without billing is not a club without a plan');
  process.env.GYMOS_COMMERCIAL = '1';
});

test.after?.(() => { console.warn = realWarn; });
