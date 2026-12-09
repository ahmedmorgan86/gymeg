import {getPool,withScope} from '../app/lib/database.ts';
import {readReportPayments} from '../app/lib/report-payments-page.ts';
const owner='staging-demo-club';
const pool=getPool();
const d=await readReportPayments(withScope,{owner,branch:'main',from:'2020-01-01',to:'2030-12-31'});
if(d.status!=='ok'){console.log('STATUS',JSON.stringify(d));}
else{
  console.log(JSON.stringify({status:d.status,version:d.version,rows:d.rows.length,next:d.next,
    first:d.rows.slice(0,2).map(r=>({id:r.payment.id,day:r.payment.day,name:r.name,breakdown:r.breakdown})),
    withInvoices:d.rows.filter(r=>(r.invoices??[]).length>0).length}));
}
await pool.end();
