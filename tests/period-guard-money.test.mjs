import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// Audit 2026-12-22, items 1-3: a closed period could still be rewritten. Voiding a November
// payment or shop sale in December changed November collections retroactively, and card or
// transfer money skipped the period check entirely because the guard was tied to cash.
// One rule now: a closed period refuses every method; cash also refuses a closed drawer day.
const op=(s,type,data={},at='2026-12-22T10:00:00Z')=>applyOperation(s,{type,branch:'main',...data},at,'QA manager',randomUUID);
const code=(fn)=>{try{fn();return 'no-throw';}catch(e){return e?.code ?? e?.constructor?.name;}};
function november(){
  let s=emptyState();
  s=op(s,'member.save',{name:'Synthetic Member',joined:'2026-11-01',expires:'2026-12-31'},'2026-11-15T10:00:00Z');
  s=op(s,'payment.add',{id:s.members[0].id,minor:500000,method:'cash'},'2026-11-15T10:00:00Z');
  s=op(s,'shop.supplier.save',{name:'Synthetic supplier'},'2026-11-15T10:00:00Z');
  s=op(s,'shop.product.save',{name:'Synthetic item',sku:'QA-PG-1',category:'protein',price:540000,lowStock:2},'2026-11-15T10:00:00Z');
  s=op(s,'shop.stock.receive',{product:s.products[0].id,supplier:s.suppliers[0].id,document:'INV-1',batch:'B1',expires:'2027-06-01',quantity:5,cost:100000},'2026-11-15T10:00:00Z');
  s=op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:1}],method:'cash'},'2026-11-15T10:00:00Z');
  s=op(s,'book.period.close',{from:'2026-11-01',to:'2026-11-30',note:'November reported'});
  return s;
}
test('voiding a November payment or shop sale after the close is refused, nothing changes',()=>{
  const s=november(),before=JSON.stringify(s);
  assert.equal(code(()=>op(s,'payment.void',{id:s.payments[0].id,reason:'wrong amount'})),'period_closed');
  assert.equal(code(()=>op(s,'shop.sale.void',{id:s.shopSales[0].id,reason:'cancelled'})),'period_closed');
  assert.equal(JSON.stringify(s),before,'November collections cannot move after reporting');
});
test('card money, returns and write-offs inside a closed period are refused by name',()=>{
  let s=november();
  s=op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:1}],method:'card'},'2026-12-10T10:00:00Z');
  const decemberSale=s.shopSales.at(-1).id;
  s=op(s,'book.period.close',{from:'2026-12-01',to:'2026-12-22',note:'December to date reported'});
  const before=JSON.stringify(s);
  assert.equal(code(()=>op(s,'payment.add',{id:s.members[0].id,minor:1000,method:'card'})),'period_closed','card payment');
  assert.equal(code(()=>op(s,'payment.add',{id:s.members[0].id,minor:1000,method:'transfer'})),'period_closed','transfer payment');
  assert.equal(code(()=>op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:1}],method:'card'})),'period_closed','card shop sale');
  assert.equal(code(()=>op(s,'shop.sale.return',{id:decemberSale,line:0,quantity:1,reason:'returned'})),'period_closed','sale return');
  assert.equal(code(()=>op(s,'shop.purchase.return',{lot:s.stockLots[0].id,quantity:1,reason:'damaged'})),'period_closed','purchase return');
  assert.equal(code(()=>op(s,'shop.stock.adjust',{id:s.stockLots[0].id,quantity:-1,reason:'write-off'})),'period_closed','stock write-off');
  assert.equal(JSON.stringify(s),before,'and nothing changed');
});
test('business after the closed period still works, card included',()=>{
  let s=november();
  s=op(s,'payment.add',{id:s.members[0].id,minor:1000,method:'card'});
  s=op(s,'shop.sale.add',{items:[{product:s.products[0].id,quantity:1}],method:'card'});
  assert.equal(s.payments.length,2);assert.equal(s.shopSales.length,2);
});
