import {Client} from 'pg';
const pw=process.env.PGPW;
const c=new Client({connectionString:`postgresql://postgres.aynycpumwcopbnkbkqhr:${encodeURIComponent(pw)}@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`,ssl:{rejectUnauthorized:false}});
await c.connect();
const r=await c.query(`select user_id, payload::jsonb->'branches' as branches from gymos.gym_states where user_id like 'tenant:%'`);
console.log(JSON.stringify(r.rows.map(x=>({owner:x.user_id,branches:(x.branches||[]).map(b=>({id:b.id,name:b.name}))}))));
await c.end();
