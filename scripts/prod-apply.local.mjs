import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let user=readFileSync(V+'username','utf8').trim();
if(!user.includes('.')) user=user+'.aynycpumwcopbnkbkqhr';
const pass=readFileSync(V+'password','utf8').trim();
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:pass,ssl:{rejectUnauthorized:false},connectionTimeoutMillis:15000,statement_timeout:60000});
await c.connect();
console.log('connected as', user.replace(/[^.]+$/,'***'));
const wa=readFileSync('/tmp/g4/supabase/migrations/20261122000000_whatsapp_scan_cursor.sql','utf8');
const alloc=readFileSync('/tmp/g4/supabase/migrations/20261121250000_invoice_allocations_gin.sql','utf8');
const big=readFileSync('/tmp/g4/supabase/migrations/20261022213838_messaging_vault_scheduler.sql','utf8');
const start=big.indexOf('CREATE OR REPLACE FUNCTION gymos.cron_install_disabled');
if(start<0) throw new Error('cron_install_disabled definition not found');
const end=big.indexOf('$$;', big.indexOf('$$', start)+2);
if(end<0) throw new Error('end of function body not found');
const cron=big.slice(start, end+3);
const steps=[['whatsapp_scan_cursor',wa],['invoice_alloc_keys',alloc],['cron_install_disabled',cron]];
for(const [name,sql] of steps){
  try{ await c.query('BEGIN'); await c.query(sql); await c.query('COMMIT'); console.log('applied',name,'ok'); }
  catch(e){ await c.query('ROLLBACK'); console.log('FAILED',name,String(e.message).slice(0,300)); }
}
const chk=await c.query(`select
  to_regclass('gymos.whatsapp_scan_cursor') is not null as cursor_table,
  (select count(*) from pg_policy p join pg_class c2 on c2.oid=p.polrelid where c2.relname='whatsapp_scan_cursor') as cursor_policies,
  (select count(*) from pg_proc pr join pg_namespace n on n.oid=pr.pronamespace where n.nspname='gymos' and pr.proname in ('invoice_alloc_keys','cron_install_disabled')) as funcs,
  to_regclass('gymos.gym_entities_invoice_allocations') is not null as alloc_index`);
console.log('verify', JSON.stringify(chk.rows[0]));
await c.end();
