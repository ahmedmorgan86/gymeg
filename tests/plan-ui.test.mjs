import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(p,'utf8');

test('the plan flags module stays client safe',()=>{
 const flags=read('app/lib/plan-flags.ts');
 assert.doesNotMatch(flags,/from '\.\/database|import\('\.\/database'\)/,'no database import may reach a client component');
 assert.match(flags,/export function planFeatureSet/);
});

test('the packet carries the plan feature block',()=>{
 const commercial=read('app/lib/commercial.ts');
 assert.match(commercial,/SELECT to_jsonb\(p\) AS plan FROM gymos\.commercial_plans p JOIN gymos\.tenant_licenses l ON l\.plan_id=p\.id/,'the club licence ships the plan features, read so an older schema without the column still works');
 assert.match(commercial,/features:planRow\?\.plan\?\.features\?\?null/);
});

test('the workspace keeps every module visible and explains a locked one',()=>{
 const ws=read('app/workspace.tsx');
 assert.match(ws,/import \{planFeatureSet\} from '\.\/lib\/plan-flags'/);
 assert.match(ws,/const plan=planFeatureSet\(packet\?\.license\?\.features\)/);
 assert.doesNotMatch(ws,/n\.id!=='pulse'\|\|plan\.pulse/,'nothing leaves the sidebar: the module stays visible');
 assert.match(ws,/page==="pulse"\?\(plan\.pulse\?PulsePage\(\):PlanLocked\("pulse"\)\)/,'opening it shows the upgrade note instead of the page');
 assert.match(ws,/automationEnabled=\{plan\.whatsappAutomation\}/);
 assert.match(ws,/gatesEnabled=\{plan\.gates\}/);
 assert.match(ws,/branchLimit:planUpgradeMessage,memberLimit:planUpgradeMessage,staffLimit:planUpgradeMessage,featureUnavailable:planUpgradeMessage/,'a refused write explains the upgrade path');
});

test('automated WhatsApp and gate setup follow the plan in their own panels',()=>{
 const wa=read('app/whatsapp-panel.tsx');
 assert.match(wa,/automationEnabled\?: boolean/);
 assert.match(wa,/tab === 'notifications' && automationEnabled && /,'the automation tabs stay visible and their body is replaced by the upgrade note');
 assert.match(wa,/\!automationEnabled && \(/,'a locked tab explains the upgrade instead of running');
 const dc=read('app/device-center.tsx');
 assert.match(dc,/gatesEnabled\?:boolean/);
 assert.match(dc,/gatesEnabled\?\(<article>/);
});
