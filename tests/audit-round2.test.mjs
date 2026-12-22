import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {reportScope} from '../app/lib/full-report.ts';

// The 22 Dec audit found four ways the shop disagreed with the books: a cash sale that walked past
// a closed period, a credit note that credited money the customer had already had back, a note
// sequence shared by every branch, and a note signed by nobody. Each test measures the number.
const now='2026-12-22T09:00:00Z';
const op=(s,type,data={},at=now,actor='Synthetic owner')=>applyOperation(s,{type,branch:'main',...data},at,actor,randomUUID);
function shop(branch='main'){
  const o=(s,type,data={})=>applyOperation(s,{type,branch,...data},now,'Synthetic owner',randomUUID);
  let s=emptyState();
  s=o(s,'shop.product.save',{name:'Synthetic protein',sku:'QA-AUD-1',category:'protein',price:30000,lowStock:2});
  const product=s.products.at(-1).id;
  s=o(s,'shop.stock.receive',{product,batch:'AUD',expires:'2027-12-01',quantity:10,cost:20000});
  return {s,product,o};
}

test('a cash sale inside a closed period is refused, and so is voiding one',()=>{
  let {s,product}=shop();
  s=op(s,'shop.sale.add',{items:[{product,quantity:1}],method:'cash'});
  const saleId=s.shopSales[0].id;
  s=op(s,'book.period.close',{from:'2026-12-01',to:'2026-12-22'});
  const before=JSON.stringify(s);
  assert.throws(()=>op(s,'shop.sale.add',{items:[{product,quantity:1}],method:'cash'}),/period_closed/,'a cash sale dated inside the closed period is refused by name');
  assert.equal(JSON.stringify(s),before,'and the refusal moved nothing');
  assert.throws(()=>op(s,'shop.sale.void',{id:saleId,reason:'after the close'}),/period_closed/,'voiding a sale inside the closed period is refused by name too');
  assert.equal(JSON.stringify(s),before,'still byte-identical');
});

test('the credit note credits what the customer still holds, not the whole invoice',()=>{
  let {s,product}=shop();
  s=op(s,'shop.sale.add',{items:[{product,quantity:3}],method:'cash'});
  const sale=s.shopSales[0];
  assert.equal(sale.total,90000,'3 x 30,000');
  s=op(s,'shop.sale.return',{id:sale.id,line:0,quantity:1,reason:'One tub returned at the counter'});
  s=op(s,'shop.sale.void',{id:sale.id,reason:'Customer cancelled the rest'});
  const note=s.shopSales[0].creditNote;
  assert.equal(note.total,60000,'900 paid - 300 already returned = 600 credited, not 900');
});

test('each branch numbers its own credit notes',()=>{
  let {s,product}=shop('main');
  s=applyOperation(s,{type:'branch.add',branch:'main',name:'Second branch'},now,'Synthetic owner',randomUUID);
  const b2=s.branches.at(-1).id;
  const o2=(state,type,data={})=>applyOperation(state,{type,branch:b2,...data},now,'Synthetic owner',randomUUID);
  s=o2(s,'shop.product.save',{name:'Second protein',sku:'QA-AUD-3',category:'protein',price:30000,lowStock:2});
  const product2=s.products.at(-1).id;
  s=o2(s,'shop.stock.receive',{product:product2,batch:'B2',expires:'2027-12-01',quantity:5,cost:20000});
  s=o2(s,'shop.sale.add',{items:[{product:product2,quantity:1}],method:'cash'});
  s=op(s,'shop.sale.add',{items:[{product,quantity:1}],method:'cash'});
  s=o2(s,'shop.sale.void',{id:s.shopSales.at(-2).id,reason:'the second branch cancels first'});
  s=op(s,'shop.sale.void',{id:s.shopSales.at(-1).id,reason:'main cancels second'});
  const notes=Object.fromEntries(s.shopSales.map(x=>[x.branch,x.creditNote.number]));
  assert.equal(notes[b2],'CN-'+b2+'-0001','the second branch starts its own sequence');
  assert.equal(notes.main,'CN-main-0001','and main is not pushed forward by another branch');
});

test('the credit note is signed by whoever cancelled the sale, not by system',()=>{
  let {s,product}=shop();
  s=op(s,'shop.sale.add',{items:[{product,quantity:1}],method:'cash'});
  s=op(s,'shop.sale.void',{id:s.shopSales[0].id,reason:'Signed test'},now,'Synthetic owner');
  assert.equal(s.shopSales[0].creditNote.actor,'Synthetic owner','the actor reaches the document');
});

test('a branch report carries only its own losses, returns and periods',()=>{
  let {s,product}=shop('main');
  s=applyOperation(s,{type:'branch.add',branch:'main',name:'Second branch'},now,'Synthetic owner',randomUUID);
  const second=s.branches.at(-1).id;
  const o=(state,type,data={})=>applyOperation(state,{type,branch:second,...data},now,'Synthetic owner',randomUUID);
  s=o(s,'shop.product.save',{name:'Second protein',sku:'QA-AUD-2',category:'protein',price:30000,lowStock:2});
  const product2=s.products.at(-1).id;
  s=o(s,'shop.stock.receive',{product:product2,batch:'AUD2',expires:'2027-12-01',quantity:5,cost:1200});
  const lot2=s.stockLots.at(-1).id;
  s=o(s,'shop.stock.adjust',{id:lot2,quantity:-1,reason:'Broken in storage on the second branch'});
  s=o(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30'});
  assert.equal(s.financeBook.stockLosses.length,1,'the loss exists on the state');
  assert.equal(s.financeBook.periods.length,1,'the period exists on the state');
  const scoped=reportScope(s,['main']);
  assert.equal((scoped.financeBook.stockLosses??[]).length,0,'the main branch report shows no loss from the second branch');
  assert.equal((scoped.financeBook.periods??[]).length,0,'and no period from it either');
  assert.equal((scoped.financeBook.purchaseReturns??[]).length,0);
  const only=reportScope(s,[second]);
  assert.equal((only.financeBook.stockLosses??[]).length,1,'the second branch still shows its own 1,200 loss');
  assert.equal(only.financeBook.stockLosses[0].minor,1200);
});

test('an expense keeps the day the club typed, and a closed month refuses it by name',()=>{
  let s=emptyState();
  s=op(s,'book.expense.add',{category:'rent',title:'November rent',minor:50000,method:'transfer',day:'2026-11-05'});
  const row=s.financeBook.expenses[0];
  assert.equal(row.day,'2026-11-05','the record carries the day the club chose, not today');
  assert.throws(()=>op(s,'book.expense.add',{category:'rent',title:'Future rent',minor:100,method:'cash',day:'2027-01-01'}),/dates/,'a future expense is still refused');
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30'});
  const before=JSON.stringify(s);
  assert.throws(()=>op(s,'book.expense.add',{category:'rent',title:'Late November',minor:100,method:'cash',day:'2026-11-15'}),/period_closed/,'an expense inside a closed month is refused by its own name, not rewritten to today');
  assert.equal(JSON.stringify(s),before,'and the refusal writes nothing');
  s=op(s,'book.expense.add',{category:'rent',title:'December rent',minor:100,method:'cash',day:'2026-12-22'});
  assert.equal(s.financeBook.expenses.length,2,'a day outside the closed month is still accepted');
});

test('a report still builds for a book written before the new collections existed',()=>{
  let s=emptyState();
  s=op(s,'book.expense.add',{category:'rent',title:'Rent',minor:5000,method:'cash',day:'2026-12-20'});
  // A club that has never used returns, write-offs or a period close has a book without those keys.
  delete s.financeBook.purchaseReturns;
  delete s.financeBook.stockLosses;
  delete s.financeBook.periods;
  const scoped=reportScope(s,['main']);
  assert.equal((scoped.financeBook.purchaseReturns??[]).length,0,'a missing collection is an empty one, not a crash');
  assert.equal((scoped.financeBook.periods??[]).length,0);
  assert.equal(scoped.financeBook.expenses.length,1,'and the report still carries the expense');
});
