import {getPool,withScope} from '../app/lib/database.ts';
const owner='staging-demo-club';
const id='proof-'+Date.now();
const pool=getPool();
const n=await withScope(owner,async c=>{
  await c.query("INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,'announcements',$2,999,'main',$3)",[owner,id,JSON.stringify({id,title:'separation proof write',body:'written by the app data layer against staging',at:new Date().toISOString()})]);
  return (await c.query("SELECT count(*)::int n FROM gymos.gym_entities WHERE owner_id=$1 AND entity_id=$2",[owner,id])).rows[0].n;
});
console.log('staging_rows_written', n, id);
await pool.end();
