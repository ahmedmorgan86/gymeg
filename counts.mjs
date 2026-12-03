import {Client} from 'pg';
const pw=process.env.PGPW;
const c=new Client({connectionString:`postgresql://postgres.aynycpumwcopbnkbkqhr:${encodeURIComponent(pw)}@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`,ssl:{rejectUnauthorized:false}});
await c.connect();
const r=await c.query(`select owner_id, count(*)::int as entities from gymos.gym_entities group by owner_id order by owner_id`);
const s=await c.query(`select user_id, revision, length(payload) as bytes from gymos.gym_states order by user_id`);
console.log(JSON.stringify({entities:r.rows,states:s.rows}));
await c.end();
