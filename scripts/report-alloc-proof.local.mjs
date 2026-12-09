import {getPool,withScope} from '../app/lib/database.ts';
import {readReportPayments} from '../app/lib/report-payments-page.ts';
const owner='staging-demo-club',branch='sample-full-branch';
const pool=getPool();
const pay=await withScope(owner,async c=>(await c.query("select entity_id,payload from gymos.gym_entities where owner_id=$1 and collection='payments' and branch=$2 order by entity_id limit 1",[owner,branch])).rows[0]);
console.log('payment', pay.entity_id, pay.payload.day, pay.payload.member);
const invId='proof-inv-alloc-1';
const inv={id:invId,member:pay.payload.member,title:'proof allocation',total:Number(pay.payload.minor),due:pay.payload.day,branch,allocations:[{payment:pay.entity_id,minor:Number(pay.payload.minor)}]};
await withScope(owner,async c=>{
  await c.query("delete from gymos.gym_entities where owner_id=$1 and entity_id=$2",[owner,invId]);
  await c.query("insert into gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) values($1,'invoices',$2,9001,$3,$4)",[owner,invId,branch,JSON.stringify(inv)]);
  const refs=await c.query("select count(*)::int n from gymos.invoice_allocation_refs where owner_id=$1 and invoice_id=$2",[owner,invId]).catch(e=>({rows:[{n:'err:'+e.code}]}));
  console.log('refs_rows', JSON.stringify(refs.rows));
});
const q={owner,branch,from:'2020-01-01',to:'2030-12-31'};
const before=await readReportPayments(withScope,q);
console.log('before', before.status, before.status==='ok'?before.rows.length:'', before.status==='ok'?before.rows.filter(r=>(r.invoices??[]).length>0).length:'');
const admin=await pool.connect();
await admin.query('ALTER FUNCTION gymos.invoice_alloc_keys(text,jsonb) RENAME TO invoice_alloc_keys_hidden');admin.release();
try{
  const after=await readReportPayments(withScope,q);
  console.log('after', after.status, after.status==='ok'?after.rows.length:'', after.status==='ok'?after.rows.filter(r=>(r.invoices??[]).length>0).length:'');
}finally{
  const back=await pool.connect();
  await back.query('ALTER FUNCTION gymos.invoice_alloc_keys_hidden(text,jsonb) RENAME TO invoice_alloc_keys');
  await back.query("delete from gymos.gym_entities where owner_id=$1 and entity_id=$2",[owner,invId]);
  const left=await back.query("select count(*)::int n from gymos.gym_entities where owner_id=$1 and entity_id=$2",[owner,invId]);
  const fn=await back.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='gymos' and p.proname='invoice_alloc_keys'");
  console.log('cleanup', JSON.stringify({invoice_left:left.rows[0].n,fn:fn.rows[0].n}));
  back.release();
}
await pool.end();
