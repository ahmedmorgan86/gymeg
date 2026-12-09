import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let u=readFileSync(V+'username','utf8').trim(); if(!u.includes('.')) u=u+'.aynycpumwcopbnkbkqhr';
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user:u,password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:30000});
await c.connect();
const m=await c.query(`select
  count(*) filter (where coalesce(payload->>'photo','')='')::int as no_photo,
  count(*) filter (where payload->>'photo' like 'data:image/webp%')::int as webp,
  count(*) filter (where payload->>'photo' like 'data:image/jpeg%')::int as jpeg,
  count(*) filter (where payload->>'photo' like 'data:image/png%')::int as png,
  count(*)::int as total
  from gymos.gym_entities where collection='members'`);
console.log('member_photos', JSON.stringify(m.rows[0]));
const d=await c.query(`select owner_id,
  coalesce(payload->'design'->>'backgroundImage','') like 'data:image/webp%' bg_webp,
  coalesce(payload->'design'->>'memberImage','') like 'data:image/webp%' mem_webp
  from gymos.gym_entities where collection='settings' limit 5`);
console.log('design', JSON.stringify(d.rows));
await c.end();
