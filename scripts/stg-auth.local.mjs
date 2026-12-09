import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-staging-db-postgres-agent-owned-gymeg-staging-e60c72/';
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user:'postgres.braehweppnziimymyqds',password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:30000});
await c.connect();
try{
  const u=await c.query("select id, email, created_at from auth.users order by created_at limit 10");
  console.log('auth_users', JSON.stringify(u.rows));
}catch(e){ console.log('auth_err', String(e.message).slice(0,120)); }
const o=await c.query("select distinct owner_id from gymos.gym_entities");
console.log('owners', JSON.stringify(o.rows));
await c.end();
