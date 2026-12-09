import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const which=process.argv[2];
const V=which==='staging'
  ?'/home/sandbox/.vault/supabase-gymeg-staging-db-postgres-agent-owned-gymeg-staging-e60c72/'
  :'/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
const user=which==='staging'?'postgres.braehweppnziimymyqds':(()=>{let u=readFileSync(V+'username','utf8').trim();return u.includes('.')?u:u+'.aynycpumwcopbnkbkqhr';})();
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:30000});
await c.connect();
const r=await c.query("select client_addr::text addr, state, application_name app, backend_start from pg_stat_activity where usename='postgres' order by backend_start desc limit 8");
console.log(which, JSON.stringify(r.rows.map(x=>({addr:x.addr,state:x.state,app:x.app,started:x.backend_start}))));
await c.end();
