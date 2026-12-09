import {getPool,withScope} from '../app/lib/database.ts';
import {readReportPayments} from '../app/lib/report-payments-page.ts';
const owner='staging-demo-club';
const pool=getPool();
const c=await pool.connect();
const stats=await c.query("select branch, count(*)::int n, sum(case when payload->>'day' ~ '^\\d{4}-\\d\\d-\\d\\d$' then 1 else 0 end)::int canonical from gymos.gym_entities where owner_id=$1 and collection='payments' group by 1",[owner]);
console.log('payments_by_branch', JSON.stringify(stats.rows));
const inv=await c.query("select count(*)::int invoices, sum(case when jsonb_typeof(payload->'allocations')='array' then 1 else 0 end)::int with_alloc from gymos.gym_entities where owner_id=$1 and collection='invoices'",[owner]);
console.log('invoices', JSON.stringify(inv.rows));
c.release();
const q={owner,branch:'sample-full-branch',from:'2020-01-01',to:'2030-12-31'};
const before=await readReportPayments(withScope,q);
console.log('before', before.status, before.status==='ok'?before.rows.length:'', before.status==='ok'?before.rows.filter(r=>(r.invoices??[]).length>0).length:'');
const admin=await pool.connect();
await admin.query('ALTER FUNCTION gymos.invoice_alloc_keys(text,jsonb) RENAME TO invoice_alloc_keys_hidden');
admin.release();
try{
  const after=await readReportPayments(withScope,q);
  console.log('after', after.status, after.status==='ok'?after.rows.length:'', after.status==='ok'?after.rows.filter(r=>(r.invoices??[]).length>0).length:'');
  if(after.status==='ok')console.log('same_ids', JSON.stringify(after.rows.map(r=>r.payment.id).slice(0,3)));
}finally{
  const back=await pool.connect();
  await back.query('ALTER FUNCTION gymos.invoice_alloc_keys_hidden(text,jsonb) RENAME TO invoice_alloc_keys');
  const chk=await back.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='gymos' and p.proname='invoice_alloc_keys'");
  console.log('function_restored', JSON.stringify(chk.rows));
  back.release();
}
await pool.end();
