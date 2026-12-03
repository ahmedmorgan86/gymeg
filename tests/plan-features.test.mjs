import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_FEATURES,planFeatureSet,planAllows,featuresForPlan} from '../app/lib/plan-features.ts';

const migration=readFileSync('supabase/migrations/20261203010000_published_plans.sql','utf8');

test('a plan without a features block keeps every module on',()=>{
 for(const value of [null,undefined,'',{},[],'x',42])assert.deepEqual(planFeatureSet(value),{pulse:true,whatsappAutomation:true,gates:true,sms:true});
 assert.deepEqual(featuresForPlan(null),{pulse:true,whatsappAutomation:true,gates:true,sms:true});
 assert.deepEqual(featuresForPlan({}),{pulse:true,whatsappAutomation:true,gates:true,sms:true});
});

test('only an explicit false takes a module away, and unknown keys are ignored',()=>{
 const set=planFeatureSet({pulse:false,whatsappAutomation:'no',gates:false,sms:true,extra:false});
 assert.deepEqual(set,{pulse:false,whatsappAutomation:true,gates:false,sms:true});
 assert.equal(planAllows(set,'pulse'),false);
 assert.equal(planAllows(set,'whatsappAutomation'),true);
 assert.equal(planAllows(set,'sms'),true);
 assert.deepEqual(Object.keys(set).sort(),[...PLAN_FEATURES].sort());
});

test('the published plan list keeps SMS on all three plans',()=>{
 for(const plan of ['basic','standard','pro']){
  const row=new RegExp(`\\('${plan}',[\\s\\S]*?'\\{[^']*"sms":true[^']*\\}'`).exec(migration);
  assert.ok(row,plan+' must publish a features block with sms on');
 }
 for(const plan of ['basic','standard','pro'])assert.match(migration,new RegExp(`\\('${plan}',`));
});

test('the plan migration never rewrites an existing licence or its limits',()=>{
 assert.doesNotMatch(migration,/UPDATE\s+gymos\.tenant_licenses/i);
 assert.doesNotMatch(migration,/DELETE\s+FROM/i);
 assert.match(migration,/ADD COLUMN IF NOT EXISTS features jsonb/);
});

test('the approved price list and limits are the ones seeded',()=>{
 for(const [plan,monthly,annual,limits] of [
  ['basic',50000,500000,'"branches":1,"members":150,"staff":5'],
  ['standard',80000,800000,'"branches":2,"members":500,"staff":20'],
  ['pro',140000,1400000,'"branches":100,"members":10000,"staff":1000'],
 ]){
  const row=new RegExp(`\\('${plan}','[^']*','EGP',${monthly},${annual},[\\s\\S]*?${limits}`).exec(migration);
  assert.ok(row,plan+' price, annual (10x) and limits must match the approved list');
 }
});

test('modules are gated on the club plan, not only on a global flag',()=>{
 const sms=readFileSync('app/api/sms-dispatch/route.ts','utf8');
 assert.match(sms,/clubAllows\(ctx\.owner,'sms'\)/);
 const pulse=readFileSync('app/api/workspace/route.ts','utf8');
 assert.match(pulse,/pulse\.evaluate'&&!\(await clubAllows\(ctx\.owner,'pulse'\)\)/);
 const wa=readFileSync('app/lib/whatsapp-server.ts','utf8');
 assert.match(wa,/clubAllows\(owner, 'whatsappAutomation'\)/);
 assert.equal((wa.match(/clubAllows\(owner,\s*'whatsappAutomation'\)/g)??[]).length,2,'pulse enqueue and the cron runner both gate');
});

test('the plan lookup runs inside the club scope, or row-level security hides it',()=>{
 const src=readFileSync('app/lib/plan-features.ts','utf8');
 assert.match(src,/\.bind\(owner\)\.first<[^>]*>\(owner\)/,'clubFeatureSet must scope the read with the club owner; an unscoped query returns no row under RLS and every feature falls back to on');
});

test('only the platform owner may change a plan, its price or what it includes',()=>{
 const commercial=readFileSync('app/lib/commercial.ts','utf8');
 assert.match(commercial,/if\(action==='plan'&&!platform\)throw new CommercialError\('platformOwnerOnly',403\)/);
 const guard=commercial.indexOf("if(action==='plan'&&!platform)");
 const write=commercial.indexOf("if(action==='plan'){const id=text(body.id,50)");
 assert.ok(guard>0&&write>guard,'the owner guard runs before the plan write');
 assert.match(commercial.slice(guard,write),/if\(!platform\)throw new CommercialError\('forbidden',403\)/);
 const panel=readFileSync('app/commercial-panel.tsx','utf8');
 const platformBranch=panel.indexOf('{platform?');
 const planForm=panel.indexOf("action:'plan'");
 assert.ok(platformBranch>0&&planForm>platformBranch,'the plan editor renders only in the platform owner view');
 assert.match(panel,/name="feature_sms"/);
 const page=readFileSync('app/platform/page.tsx','utf8');
 assert.match(page,/if\(!commercialEnabled\(\)\|\|!\(await platformAuthority\(user\)\)\)notFound\(\)/);
 const route=readFileSync('app/api/commercial/route.ts','utf8');
 assert.match(route,/if\(!user\)return reply\(\{error:'auth'\},401\)/);
});

test('the platform owner can edit every published plan from the panel',()=>{
 const panel=readFileSync('app/commercial-panel.tsx','utf8');
 assert.match(panel,/<PlanEditor plans=\{data\.plans as never\}/,'published plans render in the platform panel');
 const editor=readFileSync('app/plan-editor.tsx','utf8');
 assert.match(editor,/plans\.filter\(plan=>plan\.published&&plan\.id!=='custom'\)/,'every published plan gets a card, and unpublished rows never render one');
 assert.match(editor,/action:'plan',id:plan\.id,revision:plan\.revision/,'each card saves its own plan revision');
 assert.match(editor,/name="monthly"/);assert.match(editor,/name="annual"/);
 assert.match(editor,/\(\['branches','members','staff'\] as const\)/,'the three limits are editable');
 assert.match(editor,/\(\['sms','pulse','whatsappAutomation','gates'\] as const\)/,'the four modules are editable');
 assert.match(editor,/feature_\$\{key\}/,'each module is a named checkbox');
 assert.match(editor,/minorFromInput/);
 assert.match(editor,/plan-preview/,'the editor shows the public card preview');
});

test('the gates module follows the club plan on the device bridge',()=>{
 const route=readFileSync('app/api/device-events/route.ts','utf8');
 assert.match(route,/clubAllows\(binding\.owner,'gates'\)/);
});

test('the plan upsert binds exactly the columns it writes',()=>{
 const commercial=readFileSync('app/lib/commercial.ts','utf8');
 const insert=/INSERT INTO gymos\.commercial_plans\(([^)]*)\) VALUES\(([^)]*)\)/.exec(commercial);
 assert.ok(insert,'plan upsert found');
 const columns=insert[1].split(',').length, values=insert[2].split(',').length;
 assert.equal(values,columns,'placeholder count must match the column list');
 const params=/RETURNING id',\[([^\]]*)\]/.exec(commercial);
 assert.ok(params,'plan upsert parameters found');
 const bound=params[1];
 for(const part of ['id','name','currency','...prices','JSON.stringify(cap)','JSON.stringify(features)','body.published===true','body.revision??0'])assert.ok(bound.includes(part),part+' must be bound');
});
