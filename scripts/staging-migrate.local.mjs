// STAGING-ONLY runner. Not part of the shipped migration path; never committed.
// Deviation: 20261122030000_invoice_allocation_refs.sql transfers four trigger functions
// to role gymos_refs_maint with ALTER ... OWNER TO. On Supabase, project postgres is not
// superuser (rolsuper=false), so that transfer needs a membership the same migration's
// guard forbids ("gymos_refs_maint has role memberships; refusing to use it").
// Here those four statements are commented out and the file is recorded as applied under
// its own name. Effect on staging: those trigger functions stay owned by postgres.
import {getPool} from '../app/lib/database.ts';
import {applyPendingMigrations,readMigrationSql} from './migrations.mjs';
const DEVIATION='20261122030000_invoice_allocation_refs.sql';
const readSql=(name)=>{
  const sql=readMigrationSql(name);
  if(name!==DEVIATION) return sql;
  return sql.split('\n').map(line=>/^\s*ALTER FUNCTION .* OWNER TO gymos_refs_maint;\s*$/.test(line)
    ? `-- STAGING DEVIATION (no superuser): ${line.trim()}`
    : line).join('\n');
};
if(!process.env.MIGRATION_DATABASE_URL)throw new Error('need MIGRATION_DATABASE_URL');
process.env.DATABASE_URL=process.env.MIGRATION_DATABASE_URL;
const pool=getPool();const client=await pool.connect();
try{
  const applied=await applyPendingMigrations((sql,p)=>client.query(sql,p),{readSql,log:n=>console.log(`applied ${n}`)});
  console.log(`STAGING: ${applied.length} applied`);
}finally{client.release();await pool.end();}
