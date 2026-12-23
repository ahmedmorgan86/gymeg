import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {outstanding} from '../app/lib/extensions.ts';
import {memberCredit,paymentBreakdown} from '../app/lib/member-ledger.ts';
import {buildReport} from '../app/lib/full-report.ts';

// One family, one rule (22 December 2026): an invoice that carries live payment allocations can be
// voided, and voiding it turns that money into the member's advance credit. Before this, three
// separate paths either refused (invoice.void), skipped (a cancelled paid booking) or counted money
// that is not real (a demo member's cash in the drawer, a demo member's debt in the report).
const now='2026-12-22T09:00:00Z',day='2026-12-22';
const op=(s,type,fields={},at=now)=>applyOperation(s,{branch:'main',type,...fields},at,'QA Money',randomUUID);
function club(demo=false){let s=op(emptyState(),'member.save',{name:'Money QA',phone:'01000000088',joined:day,expires:day,awaitingSubscription:true});if(demo){s.members[0].demo=true;}s=op(s,'plan.save',{name:'Monthly 500',days:30,visits:null,minor:50000});return s;}
const assign=(s,paid)=>op(s,'plan.assign',{id:s.members[0].id,plan:s.plans[0].id,start:day,due:day,paid,method:'cash',startMode:'replaceCurrent',confirmReplace:true});

test('an invoice paid with cash can be voided, and the money comes back as credit',()=>{
  let s=assign(club(),50000);
  assert.equal(outstanding(s,s.invoices[0]),0);
  assert.equal(memberCredit(s,s.members[0].id,'main'),0,'all of it is on the invoice');
  s=op(s,'invoice.void',{id:s.invoices[0].id,reason:'wrong member'});
  assert.equal(s.invoices[0].voided,true);
  assert.equal(outstanding(s,s.invoices[0]),0,'a voided invoice owes nothing');
  assert.equal(memberCredit(s,s.members[0].id,'main'),50000,'the cash is the member credit now, not lost');
});

test('an invoice settled from advance credit can be voided, and the credit returns',()=>{
  let s=club();
  s=op(s,'payment.add',{id:s.members[0].id,minor:20000,method:'cash'}); // 200 of credit, no invoice yet
  s=assign(s,0);                                                      // the sale spends the credit
  assert.equal(memberCredit(s,s.members[0].id,'main'),0);
  const sale=s.invoices[0];
  s=op(s,'invoice.void',{id:sale.id,reason:'duplicate sale'});
  assert.equal(memberCredit(s,s.members[0].id,'main'),20000,'the credit is back where it came from');
});

test('cancelling a booking the member paid for voids the charge and returns the money',()=>{
  let s=assign(club(),50000); // subscribed and paid, so the next receipt lands on the booking
  s=op(s,'class.add',{title:'Yoga',at:'2026-12-23T17:00:00Z',capacity:10});
  const cls=s.classes[0].id;
  s=op(s,'class.price',{id:cls,price:15000,minutes:60});
  s=op(s,'class.book',{id:cls,member:s.members[0].id});
  const chargeId=s.invoices.find(i=>i.total===15000)?.id;
  assert.ok(chargeId,'the booking created a 150 invoice');
  s=op(s,'payment.add',{id:s.members[0].id,minor:15000,method:'cash'}); // pays the booking invoice
  assert.equal(outstanding(s,s.invoices.find(i=>i.id===chargeId)),0);
  s=op(s,'class.book',{id:cls,member:s.members[0].id,cancel:true});
  const after=s.invoices.find(i=>i.id===chargeId);
  assert.equal(after.voided,true,'the paid booking invoice is voided, not left open');
  assert.equal(memberCredit(s,s.members[0].id,'main'),15000,'and the cash is credit, not collected for nothing');
});

test('cancelling the whole class returns every paid member their money',()=>{
  let s=assign(club(),50000);
  s=op(s,'class.add',{title:'Spin',at:'2026-12-24T17:00:00Z',capacity:10});
  const cls=s.classes[0].id;
  s=op(s,'class.price',{id:cls,price:10000,minutes:45});
  s=op(s,'class.book',{id:cls,member:s.members[0].id});
  s=op(s,'payment.add',{id:s.members[0].id,minor:10000,method:'cash'});
  s=op(s,'class.cancel',{id:cls});
  assert.equal(s.classes[0].cancelled,true);
  assert.equal(s.invoices.filter(i=>i.total===10000).every(i=>i.voided),true,'the class charge is voided');
  assert.equal(memberCredit(s,s.members[0].id,'main'),10000);
});

test('the drawer counts real cash only: a demo member\'s payment is not expected money',()=>{
  const real=assign(club(),50000);
  const withDemo=(()=>{let s=real;const before=s.payments.length;const demo=op(s,'member.save',{name:'Demo Person',phone:'01000000077',joined:day,expires:day,awaitingSubscription:true});demo.members.at(-1).demo=true;return demo;})();
  const s2=op(withDemo,'payment.add',{id:withDemo.members.at(-1).id,minor:235000,method:'cash'});
  const closed=op(s2,'finance.close',{day,actual:50000,note:''});
  assert.equal(closed.cashClosures.at(-1).expected,50000,'only the real member\'s cash is expected in the drawer');
  assert.equal(closed.cashClosures.at(-1).difference,0,'so the cashier is not blamed for demo money');
});

test('the report\'s debt line does not count demo members',()=>{
  let s=club(true);
  s=assign(s,0); // a demo member with 500 owed
  assert.equal(outstanding(s,s.invoices[0]),50000);
  const report=buildReport(s,['main'],day,day,true,now);
  const row=report.tables.find(t=>t.key==='summary').rows.find(r=>r[0]==='المديونية الحالية');
  assert.equal(row[1],0,'demo is not money, here as everywhere else');
});

test('a released payment is filed as advance credit, not as revenue for a cancelled invoice',()=>{
  // The sale path stamps the split when the money is taken (membership). Without re-stamping, the
  // released amount stays filed as membership revenue for an invoice that no longer exists while the
  // same money is available as credit (accounting review, 23 December 2026).
  const sale=assign(club(),50000);
  assert.equal(paymentBreakdown(sale,sale.payments[0]).membership,50000,'stamped as membership when the sale took it');
  const afterSale=op(sale,'invoice.void',{id:sale.invoices[0].id,reason:'test'});
  const saleSplit=paymentBreakdown(afterSale,afterSale.payments[0]);
  assert.equal(saleSplit.credit,50000,'the whole receipt is advance now');
  assert.equal(saleSplit.membership,0,'and none of it is membership revenue');
  assert.equal(saleSplit.credit+saleSplit.membership+saleSplit.coaching,50000,'the total never changes');
  assert.equal(memberCredit(afterSale,afterSale.members[0].id,'main'),50000);
});

test('a partial release moves only the released part to advance',()=>{
  // 300 of a 500 sale paid at the counter: the receipt is stamped membership 300, the invoice keeps
  // 200 owed. Voiding it must move exactly 300 to advance and leave the total alone.
  const s=assign(club(),30000);
  assert.equal(outstanding(s,s.invoices[0]),20000,'200 still owed on the sale');
  assert.equal(paymentBreakdown(s,s.payments[0]).membership,30000);
  const after=op(s,'invoice.void',{id:s.invoices[0].id,reason:'test'});
  const split=paymentBreakdown(after,after.payments[0]);
  assert.equal(split.membership,0,'no membership revenue for a cancelled invoice');
  assert.equal(split.credit,30000,'exactly the released part is advance');
  assert.equal(memberCredit(after,after.members[0].id,'main'),30000);
});

test('a receipt that was already advance keeps its split when its invoice is voided',()=>{
  // Stamped as advance at the counter, spent later on a sale: the spend is a new movement, not a
  // rewrite, so voiding the sale must not add the same money to advance twice.
  let s=club();
  s=op(s,'payment.add',{id:s.members[0].id,minor:50000,method:'cash'});
  s=assign(s,0);
  const before=paymentBreakdown(s,s.payments[0]);
  assert.equal(before.credit,50000,'stamped advance');
  const after=op(s,'invoice.void',{id:s.invoices[0].id,reason:'test'});
  const split=paymentBreakdown(after,after.payments[0]);
  assert.equal(split.credit,50000,'still 500, not 1000');
  assert.equal(memberCredit(after,after.members[0].id,'main'),50000);
});

test('a voided invoice keeps the released links in its event, so the sheet can say who paid it',()=>{
  // The auditor's follow-up (23 December 2026): once an invoice is voided its allocations are gone,
  // so the "instalments linked to invoices" sheet had no way to say which receipts paid it. The
  // event records the pairs before the release clears them.
  let s=assign(club(),50000);
  const receipt=s.payments[0].id;
  s=op(s,'invoice.void',{id:s.invoices[0].id,reason:'wrong member'});
  const event=s.events.at(-1);
  assert.equal(event.kind,'invoice.void');
  assert.match(event.detail??'',new RegExp(`${receipt}:50000`),'the receipt and the amount released are in the detail');
  assert.match(event.detail??'',/wrong member/,'the reason staff typed is still there');
});

test('an invoice with nothing on it writes no released pairs',()=>{
  let s=assign(club(),0);
  s=op(s,'invoice.void',{id:s.invoices[0].id,reason:'duplicate sale'});
  const event=s.events.at(-1);
  assert.equal(event.detail,'duplicate sale','no empty pair list is appended');
});
