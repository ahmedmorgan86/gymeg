import {test} from 'node:test';import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {localExtensionStubs,migrationFiles,stripUnavailableExtensions} from './db-bootstrap-helpers.mjs';
import {applyPendingMigrations,baseFiles,listMigrations,readBaseSql,readMigrationSql} from '../scripts/migrations.mjs';

// The runner's job is a fresh database that matches the repository, so the test
// starts from the base schema only and lets the runner install the rest.
async function baseOnlyDb(){
  const db=new PGlite();
  await db.exec(localExtensionStubs);
  for(const file of baseFiles)await db.exec(readBaseSql(file));
  return db;
}
// PGlite's exec() runs multi-statement files and returns every result; query() takes
// parameters. The adapter gives the runner one call shape for both.
// PGlite ships no Supabase-only extensions; production runs the files unchanged.
const stubbedReadSql=name=>stripUnavailableExtensions(readMigrationSql(name));
const execFor=db=>async(sql,params)=>{
  if(params)return db.query(sql,params);
  const results=await db.exec(sql);
  const last=Array.isArray(results)?results[results.length-1]:results;
  return {rows:last?.rows??[]};
};

test('The migration runner applies every repository migration, including the published plans',async()=>{
  assert.ok(listMigrations().includes('20261203010000_published_plans.sql'),'the runner must carry the published plans migration');
  const db=await baseOnlyDb();
  try{
    const applied=await applyPendingMigrations(execFor(db),{readSql:stubbedReadSql});
    assert.deepEqual(applied,listMigrations(),'the runner must apply every supabase/migrations file in name order');
    assert.equal(applied.length,migrationFiles.length);
    const columns=(await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='gymos' AND table_name='commercial_plans'")).rows.map(row=>row.column_name);
    assert.ok(columns.includes('features'),'a fresh database must get commercial_plans.features');
    const plans=(await db.query('SELECT id,monthly_minor,annual_minor,limits,features FROM gymos.commercial_plans ORDER BY id')).rows;
    // Earlier migrations seed custom/legacy rows; the published plans are added alongside them.
    for(const id of ['basic','standard','pro'])assert.ok(plans.some(plan=>plan.id===id),`missing published plan ${id}`);
    const basic=plans.find(plan=>plan.id==='basic');
    assert.equal(basic.monthly_minor,45000);
    assert.equal(basic.annual_minor,450000);
    assert.deepEqual(basic.limits,{branches:1,members:150,staff:5});
    assert.deepEqual(basic.features,{pulse:false,whatsappAutomation:false,gates:false,sms:true,allBranchReports:false,activityExport:false,customPermissions:false}); // four flags: the three Pro-only names left the catalogue on 23 December
    const standard=plans.find(plan=>plan.id==='standard');
    assert.deepEqual(standard.limits,{branches:2,members:600,staff:20});
    assert.deepEqual(standard.features,{pulse:true,whatsappAutomation:true,gates:true,sms:true,allBranchReports:false,activityExport:false,customPermissions:false}); // Standard carries the three gated features, nothing else
  }finally{await db.close();}
});

test('Replaying the runner on an initialized database applies nothing twice',async()=>{
  const db=await baseOnlyDb();
  try{
    await applyPendingMigrations(execFor(db),{readSql:stubbedReadSql});
    const before=(await db.query("SELECT revision FROM gymos.commercial_plans WHERE id='basic'")).rows[0].revision;
    const again=await applyPendingMigrations(execFor(db),{readSql:stubbedReadSql});
    assert.deepEqual(again,[],'a second run must find nothing pending');
    const ledger=(await db.query('SELECT count(*)::int AS n FROM gymos.schema_migrations')).rows[0].n;
    assert.equal(ledger,migrationFiles.length,'each migration must be recorded exactly once');
    const after=(await db.query("SELECT revision FROM gymos.commercial_plans WHERE id='basic'")).rows[0].revision;
    assert.equal(after,before,'a replay must not rewrite the published plans');
    const policies=(await db.query("SELECT count(*)::int AS n FROM pg_policies WHERE schemaname='gymos' AND policyname='server_access'")).rows[0].n;
    assert.equal(policies,0,'a replay must not restore the legacy unscoped policy');
  }finally{await db.close();}
});
