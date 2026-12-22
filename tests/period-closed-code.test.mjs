import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// A refusal must name its reason. A write inside a closed month threw 'transition', so the
// screen said "This transition is no longer available. Refresh." — the club refreshed and
// tried again instead of learning the month was closed. Measured live on adb1f0c2 06:30Z:
// POST /api/workspace -> 400 {"error":"transition"} for a void inside closed November.

const op=(s,type,data={},at='2026-12-22T10:00:00Z')=>applyOperation(s,{type,branch:'main',...data},at,'QA manager',randomUUID);
function setup(){
  let s=emptyState();
  s=op(s,'shop.supplier.save',{name:'Synthetic supplier'});
  s=op(s,'shop.product.save',{name:'Synthetic item',sku:'QA-PC-1',category:'protein',price:2000,lowStock:2});
  s=op(s,'book.expense.add',{title:'November expense',category:'other',minor:90000,method:'cash',day:'2026-11-07'});
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30',note:'November report handed over'});
  return s;
}
const code=(fn)=>{try{fn();return 'no-throw';}catch(e){return e?.code ?? e?.constructor?.name;}};

test('voiding an expense inside a closed month is refused as period_closed',()=>{
  const s=setup();
  assert.equal(code(()=>op(s,'book.expense.void',{id:s.financeBook.expenses[0].id,reason:'after the close'})),'period_closed');
  assert.equal(s.financeBook.expenses[0].voided,false,'the expense is untouched');
});

test('a write dated inside the closed month is refused as period_closed',()=>{
  const s=setup();
  assert.equal(code(()=>op(s,'book.expense.add',{title:'Inside November',category:'other',minor:500,method:'cash',day:'2026-11-20'})),'period_closed');
});

test('a cash write made while the current month is closed is refused as period_closed',()=>{
  let s=setup();
  s=op(s,'book.purchase.add',{supplier:s.suppliers[0].id,reference:'PC-1',due:'2026-12-30',paid:0,method:'transfer',lines:[{product:s.products[0].id,quantity:2,cost:100,batch:'QA',expires:'2027-01-01'}]});
  // now sits inside the closed month: the payment itself would land in November
  assert.equal(code(()=>op(s,'book.supplier.pay',{id:s.financeBook.purchases[0].id,minor:50,method:'cash'},'2026-11-25T10:00:00Z')),'period_closed');
});

test('a closed cash day is still a transition, not a closed month',()=>{
  let s=emptyState();
  s=op(s,'finance.close',{day:'2026-12-22',actual:0,note:'cash day closed'});
  assert.equal(code(()=>op(s,'book.expense.add',{title:'Same day',category:'other',minor:500,method:'cash',day:'2026-12-22'})),'transition');
});
