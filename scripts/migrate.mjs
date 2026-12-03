import {getPool} from '../app/lib/database.ts';
import {assertFreshDatabase} from './migration-preflight.mjs';
import {applyPendingMigrations,baseFiles,readBaseSql} from './migrations.mjs';
if(!process.env.MIGRATION_DATABASE_URL)throw new Error('Set a separate administrative MIGRATION_DATABASE_URL securely before migration. The runtime login cannot alter schemas.');
process.env.DATABASE_URL=process.env.MIGRATION_DATABASE_URL;
const pool=getPool();const client=await pool.connect();
const exec=(sql,params)=>client.query(sql,params);
try{
  await assertFreshDatabase(client);
  await client.query('BEGIN');
  for(const file of baseFiles)await client.query(readBaseSql(file));
  await client.query('COMMIT');
  // Incremental migrations run one file at a time outside a wrapping transaction:
  // several create indexes CONCURRENTLY, which PostgreSQL refuses inside a transaction block.
  const applied=await applyPendingMigrations(exec,{log:name=>console.log(`applied ${name}`)});
  console.log(`GymEG schema initialized: ${baseFiles.length} base files and ${applied.length} incremental migration(s) applied.`);
}catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();await pool.end();}
