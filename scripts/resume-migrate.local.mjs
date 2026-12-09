import {getPool} from '../app/lib/database.ts';
import {applyPendingMigrations} from './migrations.mjs';
if(!process.env.MIGRATION_DATABASE_URL)throw new Error('need MIGRATION_DATABASE_URL');
process.env.DATABASE_URL=process.env.MIGRATION_DATABASE_URL;
const pool=getPool();const client=await pool.connect();
const exec=(sql,params)=>client.query(sql,params);
try{
  const applied=await applyPendingMigrations(exec,{log:name=>console.log(`applied ${name}`)});
  console.log(`RESUMED: ${applied.length} incremental migration(s) applied.`);
}finally{client.release();await pool.end();}
