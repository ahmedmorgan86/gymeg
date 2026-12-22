import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {supplierDue} from '../app/lib/finance-book.ts';
import {validateBackup} from '../app/lib/backup.ts';

// A club buys goods on credit, then sends part of them back to the supplier. Until now the supplier's
// balance only ever went down by money paid: the stock left the shelf, the invoice stayed whole, and
// the club owed the supplier for goods it no longer had. The return is a debit note against the
// invoice - no cash moves here; a refund the supplier hands back is a separate cash movement.
const now='2026-12-22T09:00:00Z';
const op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'Synthetic owner',randomUUID);
function setup(){
  let s=emptyState();
  s=op(s,'shop.supplier.save',{name:'Synthetic supplier'});
  s=op(s,'shop.product.save',{name:'Synthetic protein',sku:'QA-RET-1',category:'protein',price:25000,lowStock:2});
  s=op(s,'book.purchase.add',{supplier:s.suppliers[0].id,reference:'RET-INVOICE-001',due:'2026-12-31',paid:0,method:'cash',lines:[{product:s.products[0].id,quantity:10,cost:10000,batch:'RET',expires:'2027-12-01'}]});
  return s;
}
test('a purchase return lowers what the supplier is owed by exactly the goods returned',()=>{
  let s=setup();
  const purchase=s.financeBook.purchases[0], lot=s.stockLots[0];
  const dueBefore=supplierDue(s,purchase.id);
  assert.equal(dueBefore,100000,'the invoice starts at 10 x 10,000 minor');
  s=op(s,'shop.purchase.return',{lot:lot.id,quantity:4,reason:'Damaged in transit'});
  const dueAfter=supplierDue(s,purchase.id);
  assert.equal(dueAfter,60000,'4 returned at 10,000 each comes off the invoice');
  assert.equal(dueBefore-dueAfter,40000);
  assert.equal(s.stockLots[0].remaining,6,'the goods leave the shelf with the return');
  assert.equal(s.financeBook.purchaseReturns.length,1);
  assert.equal(s.financeBook.purchaseReturns[0].purchase,purchase.id,'the return is tied to the invoice');
});
test('a return cannot exceed the stock on hand or the invoice, and never changes the source',()=>{
  const s=setup(), lot=s.stockLots[0];
  const before=JSON.stringify(s);
  assert.throws(()=>op(s,'shop.purchase.return',{lot:lot.id,quantity:11,reason:'too many'}),/stock/);
  assert.equal(JSON.stringify(s),before,'a rejected return leaves the state untouched');
});
test('the backup validator refuses a return that does not match its quantity and cost',()=>{
  let s=setup();
  s=op(s,'shop.purchase.return',{lot:s.stockLots[0].id,quantity:2,reason:'Wrong size'});
  assert.equal(supplierDue(s,s.financeBook.purchases[0].id),80000);
  const forged=structuredClone(s);forged.financeBook.purchaseReturns[0].minor=1;
  assert.throws(()=>validateBackup(forged),/purchase return total/);
  const orphan=structuredClone(s);orphan.financeBook.purchaseReturns[0].purchase='nope';
  assert.throws(()=>validateBackup(orphan),/purchase return reference/);
});
