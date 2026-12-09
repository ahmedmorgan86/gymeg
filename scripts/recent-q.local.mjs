import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const S='/home/sandbox/.vault/supabase-gymeg-staging-db-postgres-agent-owned-gymeg-staging-e60c72/';
const P='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
async function probe(label,V,user){
  const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:30000});
  await c.connect();
  const r=await c.query("select client_addr::text addr, state, left(regexp_replace(query,'\\s+',' ','g'),90) q, to_char(state_change,'HH24:MI:SS') ch from pg_stat_activity where usename='postgres' and state_change > now() - interval '3 minutes' order by state_change desc limit 6");
  console.log(label, JSON.stringify(r.rows));
  await c.end();
}
await probe('STAGING',S,'postgres.braehweppnziimymyqds');
let pu=readFileSync(P+'username','utf8').trim(); if(!pu.includes('.')) pu=pu+'.aynycpumwcopbnkbkqhr';
await probe('PROD',P,pu);
