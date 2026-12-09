import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let user=readFileSync(V+'username','utf8').trim();
if(!user.includes('.')) user=user+'.aynycpumwcopbnkbkqhr';
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:readFileSync(V+'password','utf8').trim(),ssl:{rejectUnauthorized:false},statement_timeout:60000});
await c.connect();
const p=await c.query(`select entity_id, owner_id, payload from gymos.gym_entities
 where collection='payments' and (payload::text like '%A07A5068%' or payload::text like '%1DCDA754%' or payload::text like '%DFC8306C%')`);
console.log('payments_found', p.rows.length);
for(const r of p.rows) console.log('PAY', r.entity_id, r.owner_id, JSON.stringify(r.payload).slice(0,500));
if(p.rows.length){
  const o=p.rows[0].owner_id;
  const inv=await c.query(`select entity_id, payload, gymos.invoice_alloc_keys(owner_id,payload) as keys
    from gymos.gym_entities where collection='invoices' and owner_id=$1`,[o]);
  console.log('invoices_for_owner', inv.rows.length);
  for(const r of inv.rows.slice(0,4)) console.log('INV', r.entity_id, 'keys', JSON.stringify(r.keys), 'payload', JSON.stringify(r.payload).slice(0,300));
  const all=await c.query(`select count(*)::int as n, count(*) filter (where cardinality(gymos.invoice_alloc_keys(owner_id,payload))>=0)::int as ok
    from gymos.gym_entities where collection='invoices' and owner_id=$1`,[o]);
  console.log('alloc_eval', JSON.stringify(all.rows[0]));
  const names=await c.query(`select payload->>'id' as member_id, payload->>'name' as name from gymos.gym_entities where collection='members' and owner_id=$1`,[o]);
  console.log('members', JSON.stringify(names.rows));
}
await c.end();
