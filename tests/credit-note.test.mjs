import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// A customer buys supplements, pays, and the sale is cancelled the same day. The receipt says
// "voided", which is the club's record - the customer has nothing to file. A credit note is the
// document for that, with its own number, its own amount and the reason.
const now='2026-12-22T09:00:00Z';
const op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'Synthetic owner',randomUUID);
function sold(){
  let s=emptyState();
  s=op(s,'shop.product.save',{name:'Synthetic protein',sku:'QA-CN-1',category:'protein',price:25000,lowStock:2});
  s=op(s,'shop.stock.receive',{product:s.products[0].id,batch:'CN',expires:'2027-12-01',quantity:10,cost:10000});
  s=op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:3}],method:'cash'});
  return s;
}
test('voiding a sale issues a credit note for exactly the money the customer paid',()=>{
  let s=sold();
  const sale=s.shopSales[0];
  assert.equal(sale.total,75000,'3 x 25,000 minor');
  assert.equal(sale.creditNote,undefined,'nothing is issued while the sale stands');
  s=op(s,'shop.sale.void',{id:sale.id,reason:'Customer returned the tubs unopened'});
  const note=s.shopSales[0].creditNote;
  assert.ok(note,'the cancellation carries a credit note');
  assert.equal(note.total,75000,'the credit is the full receipt');
  assert.equal(note.reason,'Customer returned the tubs unopened');
  assert.match(note.number,/^CN-main-\d{4}$/,'the note has its own number');
  assert.equal(s.stockLots[0].remaining,10,'the stock is back on the shelf');
});
test('each credit note gets its own number and a second void is refused',()=>{
  let s=sold();
  s=op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:1}],method:'card'});
  const [first,second]=s.shopSales;
  s=op(s,'shop.sale.void',{id:first.id,reason:'Cancelled at the counter'});
  s=op(s,'shop.sale.void',{id:second.id,reason:'Wrong item'});
  const numbers=s.shopSales.map(x=>x.creditNote.number);
  assert.equal(new Set(numbers).size,2,'two cancellations, two numbers');
  assert.deepEqual(numbers,['CN-main-0001','CN-main-0002']);
  const before=JSON.stringify(s);
  assert.throws(()=>op(s,'shop.sale.void',{id:first.id,reason:'again'}),/transition/);
  assert.equal(JSON.stringify(s),before,'a refused void changes nothing');
});
