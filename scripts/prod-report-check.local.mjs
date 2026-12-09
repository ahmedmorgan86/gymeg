import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let user=readFileSync(V+'username','utf8').trim();
if(!user.includes('.')) user=user+'.aynycpumwcopbnkbkqhr';
const pass=readFileSync(V+'password','utf8').trim();
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:pass,ssl:{rejectUnauthorized:false},statement_timeout:60000});
await c.connect();
const clubs=await c.query("select owner_id, count(*)::int as payments from gymos.gym_entities where collection='payments' group by owner_id order by 2 desc limit 3");
console.log('clubs_with_payments', JSON.stringify(clubs.rows));
if(clubs.rows.length){
  const o=clubs.rows[0].owner_id;
  const inv=await c.query("select count(*)::int as invoices from gymos.gym_entities where collection='invoices' and owner_id=$1",[o]);
  const keys=await c.query("select count(*)::int as invoices_with_keys from gymos.gym_entities where collection='invoices' and owner_id=$1 and cardinality(gymos.invoice_alloc_keys(owner_id,payload))>=0",[o]);
  console.log('club', o, 'invoices', inv.rows[0].invoices, 'evaluated_by_invoice_alloc_keys', keys.rows[0].invoices_with_keys);
  const cur=await c.query("select count(*)::int as cursor_rows from gymos.whatsapp_scan_cursor");
  console.log('whatsapp_scan_cursor_rows', cur.rows[0].cursor_rows);
}
await c.end();
