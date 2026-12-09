import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let u=readFileSync(V+'username','utf8').trim(); if(!u.includes('.')) u=u+'.aynycpumwcopbnkbkqhr';
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user:u,password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:30000});
await c.connect();
const r=await c.query(`select id, email, raw_app_meta_data->>'provider' provider,
  (raw_user_meta_data ? 'picture') has_picture,
  (raw_user_meta_data ? 'avatar_url') has_avatar_url,
  (raw_user_meta_data ? 'gymos_avatar') has_gymos_avatar,
  substring(coalesce(raw_user_meta_data->>'picture', raw_user_meta_data->>'avatar_url') from '^https?://([^/]+)') photo_host,
  created_at::date created
  from auth.users order by created_at limit 15`);
console.log(JSON.stringify(r.rows));
await c.end();
