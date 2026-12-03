import {readdirSync,readFileSync} from 'node:fs';

export const baseDir=new URL('../db/',import.meta.url);
export const migrationDir=new URL('../supabase/migrations/',import.meta.url);

/** Base bootstrap files. They create the schema the incremental migrations build on. */
export const baseFiles=['postgres.sql','entities.sql','access-events.sql'];

export const listMigrations=()=>readdirSync(migrationDir).filter(name=>name.endsWith('.sql')).sort();
export const readBaseSql=name=>readFileSync(new URL(name,baseDir),'utf8');
export const readMigrationSql=name=>readFileSync(new URL(name,migrationDir),'utf8');

/** The ledger is the only record of what the runner already applied. A migration that
 *  was applied by hand on an existing database has no ledger row, so the runner is
 *  restricted to fresh databases by assertFreshDatabase() in migrate.mjs. */
export const ledgerSql=`CREATE TABLE IF NOT EXISTS gymos.schema_migrations(
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

/**
 * Apply every supabase/migrations/*.sql the ledger has not recorded, in name order.
 * Each file is applied once and its ledger row is written immediately after it
 * succeeds, so a re-run resumes where a failed run stopped instead of replaying
 * earlier migrations over live policies.
 * @param {(sql:string,params?:unknown[])=>Promise<{rows:any[]}>} exec
 * @param {{log?:(name:string)=>void,readSql?:(name:string)=>string}} [options] readSql lets a
 *   test supply the same file with platform-only extensions stubbed out.
 */
export async function applyPendingMigrations(exec,{log=()=>{},readSql=readMigrationSql}={}){
  await exec(ledgerSql);
  const {rows}=await exec('SELECT name FROM gymos.schema_migrations');
  const applied=new Set(rows.map(row=>row.name));
  const pending=listMigrations().filter(name=>!applied.has(name));
  for(const name of pending){
    await exec(readSql(name));
    await exec('INSERT INTO gymos.schema_migrations(name) VALUES($1) ON CONFLICT(name) DO NOTHING',[name]);
    log(name);
  }
  return pending;
}
