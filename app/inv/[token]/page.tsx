import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {readSpaceCore} from '../../lib/server-workspace';
import {invoiceView,verifyInvoiceLink} from '../../lib/invoice-link';
import PrintButton from './print-button';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Invoice | فاتورة',robots:{index:false,follow:false}};
const money=(m:number,c:string)=>(m/100).toFixed(2)+' '+c;
export default async function Page({params,searchParams}:{params:Promise<{token:string}>;searchParams:Promise<{lang?:string}>}){
 const {token}=await params,{lang}=await searchParams,link=verifyInvoiceLink(token);
 if(!link)notFound();
 const {state}=await readSpaceCore(link.owner),v=invoiceView(state,link.branch,link.invoice);
 if(!v)notFound();
 const ar=lang!=='en',t=(a:string,e:string)=>ar?a:e;
 return <main dir={ar?'rtl':'ltr'} lang={ar?'ar':'en'} style={{maxWidth:560,margin:'0 auto',padding:'24px 16px',fontFamily:'system-ui,sans-serif',color:'#111',background:'#fff',minHeight:'100vh'}}>
  <h1 style={{fontSize:'1.4rem',margin:0}}>{v.club}</h1>
  {v.branch&&<p style={{margin:'4px 0 0',color:'#555'}}>{v.branch}</p>}
  <h2 style={{fontSize:'1.1rem',margin:'20px 0 4px'}}>{t('فاتورة','Invoice')}{v.invoice.voided?t(' · ملغاة',' · Voided'):''}</h2>
  <p style={{margin:0}}>{v.member.name} · {v.invoice.title}</p>
  <p dir="ltr" style={{margin:'4px 0 16px',color:'#666',fontSize:'.8rem',textAlign:ar?'right':'left',overflowWrap:'anywhere'}}>{v.invoice.id}</p>
  <table style={{width:'100%',borderCollapse:'collapse'}}><tbody>
   {v.discount>0&&<><tr><td style={cell}>{t('السعر الأساسي','Base price')}</td><td style={val}>{money(v.base,v.currency)}</td></tr><tr><td style={cell}>{t('الخصم','Discount')}{v.promo?` (${v.promo})`:''}</td><td style={val}>{money(v.discount,v.currency)}</td></tr></>}
   <tr><td style={cell}>{t('الإجمالي','Total')}</td><td style={val}>{money(v.invoice.total,v.currency)}</td></tr>
   <tr><td style={cell}>{t('المدفوع','Paid')}</td><td style={val}>{money(v.paid,v.currency)}</td></tr>
   <tr><td style={cell}><b>{t('المتبقي','Balance')}</b></td><td style={val}><b>{money(v.outstanding,v.currency)}</b></td></tr>
   <tr><td style={cell}>{t('الاستحقاق','Due')}</td><td style={val} dir="ltr">{v.invoice.due}</td></tr>
  </tbody></table>
  <PrintButton label={t('طباعة / حفظ PDF','Print / save as PDF')}/>
  <style>{`@media print{.no-print{display:none!important}}`}</style>
 </main>;
}
const cell={padding:'10px 0',borderBottom:'1px solid #ddd'} as const;
const val={padding:'10px 0',borderBottom:'1px solid #ddd',textAlign:'end'} as const;
