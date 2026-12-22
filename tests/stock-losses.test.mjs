import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {validateBackup} from '../app/lib/backup.ts';
import {buildReport} from '../app/lib/full-report.ts';

// A club writes off damaged stock. Before this, shop.stock.adjust moved `remaining` and nothing else:
// 10 units at 1,000 minor left the shelf, the shop margin did not move, and the loss appeared nowhere
// in the books. Now the loss is a line in the summary and a table in the report.
const now='2026-12-22T09:00:00Z';
const op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'Synthetic owner',randomUUID);
function setup(){
  let s=emptyState();
  s=op(s,'shop.product.save',{name:'Synthetic protein',sku:'QA-LOSS-1',category:'protein',price:25000,lowStock:2});
  s=op(s,'shop.stock.receive',{product:s.products[0].id,batch:'LOSS',expires:'2027-12-01',quantity:20,cost:1000});
  return s;
}
const marginRow=(report)=>report.tables.find(t=>t.key==='summary').rows.find(r=>/Shop margin after stock losses/.test(r[0]));
test('a write-off takes the loss out of the shop margin and appears in the report',()=>{
  let s=setup();
  const before=marginRow(buildReport(s,['main'],'2026-12-01','2026-12-31',false,now));
  assert.ok(before,'the summary carries the margin line');
  s=op(s,'shop.stock.adjust',{id:s.stockLots[0].id,quantity:-10,reason:'Damaged in storage'});
  assert.equal(s.stockLots[0].remaining,10,'the stock leaves the shelf');
  assert.equal(s.financeBook.stockLosses.length,1,'the loss is recorded once');
  assert.equal(s.financeBook.stockLosses[0].minor,10000,'10 units at 1,000 minor');
  const report=buildReport(s,['main'],'2026-12-01','2026-12-31',false,now);
  const after=marginRow(report);
  const losses=report.tables.find(t=>t.key==='stock_losses');
  assert.ok(losses,'the loss is a table in the report, not only a number in the summary');
  assert.equal(losses.rows.length,1);
  assert.match(losses.rows[0].join(' '),/Damaged in storage/);
  assert.notEqual(before[1],after[1],'the margin moved');
});
test('finding stock is a correction, not income, and never creates a loss line',()=>{
  let s=setup();
  s=op(s,'shop.stock.adjust',{id:s.stockLots[0].id,quantity:5,reason:'Recount found five more'});
  assert.equal(s.stockLots[0].remaining,25);
  assert.equal((s.financeBook?.stockLosses??[]).length,0);
});
test('the backup validator refuses a loss whose money is not quantity x cost',()=>{
  let s=setup();
  s=op(s,'shop.stock.adjust',{id:s.stockLots[0].id,quantity:-3,reason:'Broken'});
  const forged=structuredClone(s);forged.financeBook.stockLosses[0].minor=1;
  assert.throws(()=>validateBackup(forged),/stock loss total/);
});
