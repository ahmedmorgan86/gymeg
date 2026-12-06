import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {invoiceMessage,invoiceView,signInvoiceLink,verifyInvoiceLink} from '../app/lib/invoice-link.ts';
process.env.PAYMENT_INTENT_SECRET='x'.repeat(64);
const now='2026-10-17T10:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'operator',randomUUID);
function sold(){let s=op(emptyState(),'member.save',{name:'Sara Ali',phone:'01000000001',joined:'2026-09-01',expires:'2026-09-02'});s=op(s,'plan.save',{name:'Monthly',days:30,visits:null,minor:50000});s=op(s,'promotion.save',{code:'T10',name:'Test',kind:'percent',value:10,from:'2026-10-01',to:'2026-10-31',maxUses:2,appliesTo:'both'});return op(s,'plan.assign',{id:s.members[0].id,plan:s.plans[0].id,start:'2026-10-17',due:'2026-10-17',paid:0,method:'cash',promo:s.promotions[0].id});}
test('Invoice link verifies, expires and cannot be forged or moved to another invoice',()=>{
 const t=signInvoiceLink('tenant:a','main','inv1',1000);
 assert.deepEqual(verifyInvoiceLink(t,2000),{owner:'tenant:a',branch:'main',invoice:'inv1',expires:1000/1000+90*86400});
 assert.equal(verifyInvoiceLink(t,1000+91*86400*1000),null);
 const [p,sig]=t.split('.');const forged=Buffer.from(JSON.stringify({o:'tenant:b',b:'main',i:'inv1',e:9999999999})).toString('base64url');
 assert.equal(verifyInvoiceLink(forged+'.'+sig,2000),null);
 assert.equal(verifyInvoiceLink(p+'.'+'A'.repeat(43),2000),null);
 assert.equal(verifyInvoiceLink('garbage',2000),null);
});
test('Invoice message carries discount, balance and link, in Arabic and English',()=>{
 const s=sold(),i=s.invoices[0],v=invoiceView(s,'main',i.id);
 assert.equal(v.outstanding,45000);assert.equal(v.discount,5000);
 const ar=invoiceMessage(v,'https://gymeg.com/inv/x',true),en=invoiceMessage(v,'https://gymeg.com/inv/x',false);
 assert.match(ar,/الخصم: 50\.00 EGP \(Test\)/);assert.match(ar,/المتبقي: 450\.00 EGP/);assert.match(ar,/https:\/\/gymeg\.com\/inv\/x$/);
 assert.match(en,/Balance: 450\.00 EGP/);assert.match(en,/Discount: 50\.00 EGP \(Test\)/);
 assert.equal(invoiceView(s,'other',i.id),null);
});
test('A voided invoice reads as zero balance',()=>{let s=sold();s=op(s,'invoice.void',{id:s.invoices[0].id,reason:'x'});assert.equal(invoiceView(s,'main',s.invoices[0].id).outstanding,0);});
