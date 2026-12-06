import {createHmac,timingSafeEqual} from 'node:crypto';
import type {GymState} from './domain.ts';
import {invoiceOutstanding} from './member-ledger.ts';

const TTL_SECONDS=90*24*3600;
const b64=(s:string)=>Buffer.from(s,'utf8').toString('base64url');
function linkKey(){const secret=process.env.PAYMENT_INTENT_SECRET;if(!secret)throw Error('invoiceLinkSecretMissing');return createHmac('sha256',secret).update('gymeg-invoice-link-v1').digest();}
const mac=(payload:string)=>createHmac('sha256',linkKey()).update(payload).digest('base64url');
export type InvoiceLink={owner:string;branch:string;invoice:string;expires:number};
/** A capability link: it names one invoice, expires after 90 days and cannot be forged without the server secret. */
export function signInvoiceLink(owner:string,branch:string,invoice:string,nowMs=Date.now()){const payload=b64(JSON.stringify({o:owner,b:branch,i:invoice,e:Math.floor(nowMs/1000)+TTL_SECONDS}));return payload+'.'+mac(payload);}
export function verifyInvoiceLink(token:string,nowMs=Date.now()):InvoiceLink|null{
 if(!/^[A-Za-z0-9_-]{20,1500}\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [payload,sig]=token.split('.');
 try{
  const expected=Buffer.from(mac(payload)),given=Buffer.from(sig);
  if(expected.length!==given.length||!timingSafeEqual(expected,given))return null;
  const v=JSON.parse(Buffer.from(payload,'base64url').toString('utf8')) as {o?:unknown;b?:unknown;i?:unknown;e?:unknown};
  if(typeof v.o!=='string'||typeof v.b!=='string'||typeof v.i!=='string'||typeof v.e!=='number'||v.e*1000<nowMs)return null;
  return {owner:v.o,branch:v.b,invoice:v.i,expires:v.e};
 }catch{return null;}
}
export function invoiceView(s:GymState,branch:string,invoiceId:string){
 const invoice=s.invoices?.find(i=>i.id===invoiceId&&i.branch===branch);if(!invoice)return null;
 const member=s.members.find(m=>m.id===invoice.member&&m.branch===branch);if(!member)return null;
 const outstanding=invoiceOutstanding(s,invoice),paid=invoice.voided?0:invoice.total-outstanding;
 return {invoice,member,club:s.settings.name,branch:s.branches.find(b=>b.id===branch)?.name??'',currency:s.settings.currency,paid,outstanding,base:invoice.pricing?.base??invoice.total,discount:invoice.pricing?.discount??0,promo:invoice.pricing?.promo?.name};
}
const amount=(minor:number,currency:string)=>(minor/100).toFixed(2)+' '+currency;
/** The WhatsApp text for one invoice. Pure, so the exact words are testable. */
export function invoiceMessage(v:NonNullable<ReturnType<typeof invoiceView>>,link:string,ar:boolean){
 const c=v.currency,lines=ar?[`فاتورة من ${v.club}${v.branch?` (${v.branch})`:''}`,`${v.member.name} · ${v.invoice.title}`]:[`Invoice from ${v.club}${v.branch?` (${v.branch})`:''}`,`${v.member.name} · ${v.invoice.title}`];
 if(v.discount>0)lines.push(ar?`السعر الأساسي: ${amount(v.base,c)} · الخصم: ${amount(v.discount,c)}${v.promo?` (${v.promo})`:''}`:`Base price: ${amount(v.base,c)} · Discount: ${amount(v.discount,c)}${v.promo?` (${v.promo})`:''}`);
 lines.push(ar?`الإجمالي: ${amount(v.invoice.total,c)} · المدفوع: ${amount(v.paid,c)} · المتبقي: ${amount(v.outstanding,c)}`:`Total: ${amount(v.invoice.total,c)} · Paid: ${amount(v.paid,c)} · Balance: ${amount(v.outstanding,c)}`);
 lines.push(ar?`الاستحقاق: ${v.invoice.due}`:`Due: ${v.invoice.due}`);
 lines.push(ar?`عرض وطباعة الفاتورة: ${link}`:`View and print the invoice: ${link}`);
 return lines.join('\n');
}
