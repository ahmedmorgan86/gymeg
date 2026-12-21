// Credit and cash are the same money and settle the same way: open invoices by due date, then by
// the date they were created. Before this, cash was oldest-first and credit newest-first, so a
// member with 200 of credit who bought a 100 add-on ended up owing 100 on the sauna while 200 sat
// as credit, and the club chased money it already had.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {invoiceOutstanding,memberCredit} from '../app/lib/member-ledger.ts';

const now='2026-12-21T10:00:00Z';

function club(){
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  // The demo finance book refers to branches this test does not create; start it empty.
  s.financeBook={expenses:[],purchases:[],supplierPayments:[],shifts:[],movements:[],cashMovements:[]};
  s.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s.plans=[{id:'p1',name:'Monthly',days:30,visits:null,minor:50000,branch:'main',archived:false}];
  s.addons=[{id:'a1',name:'Sauna',category:'extra',minor:10000,branch:'main',archived:false}];
  return s;
}
const run=(s,op)=>applyOperation(s,{branch:'main',...op},now,'Sara Reception',randomUUID);

test('credit settles the older invoice, not the newest one',()=>{
  let s=club();
  // 500 membership, paid in cash.
  s=run(s,{type:'plan.assign',id:'m1',plan:'p1',start:'2026-12-21',paid:50000,method:'cash'});
  // 200 advance, which becomes credit.
  s=run(s,{type:'payment.add',id:'m1',minor:20000,method:'cash'});
  assert.equal(memberCredit(s,'m1','main'),20000);
  // A 100 sauna, unpaid.
  s=run(s,{type:'addon.sell',id:'a1',member:'m1'});
  const sauna=s.invoices.find(i=>i.title==='Sauna');
  assert.equal(invoiceOutstanding(s,sauna),0,'the credit covers the sauna, so nothing is chased');
  assert.equal(memberCredit(s,'m1','main'),10000,'100 of credit is left, not 200');
  // A 500 renewal: it takes the remaining 100 of credit.
  s=run(s,{type:'plan.assign',id:'m1',plan:'p1',start:'2027-01-20',paid:40000,method:'cash'});
  const renewal=s.invoices.filter(i=>i.title!=='Sauna').sort((a,b)=>a.due.localeCompare(b.due)).at(-1);
  assert.equal(invoiceOutstanding(s,renewal),40000,'500 invoice less the 100 of credit that was left');
  assert.equal(memberCredit(s,'m1','main'),0,'no credit is left sitting after it was applied');
  assert.equal(invoiceOutstanding(s,sauna),0,'the sauna stays settled');
});

test('the allocator is one function and both paths use it',()=>{
  const ledger=require('node:fs').readFileSync(new URL('../app/lib/member-ledger.ts',import.meta.url),'utf8');
  assert.match(ledger,/export function allocateAcrossInvoices/);
  assert.match(ledger,/sort\(\(a,b\)=>a\.due\.localeCompare\(b\.due\)\|\|\(a\.at\?\?''\)\.localeCompare\(b\.at\?\?''\)\)/,'due date, then creation date');
  assert.match(ledger,/export function settlePayment\(state:GymState,payment:Payment\)\{allocateAcrossInvoices\(/);
  const addons=require('node:fs').readFileSync(new URL('../app/lib/addons.ts',import.meta.url),'utf8');
  assert.match(addons,/settlePayment\(s,/,'addon.sell settles through the allocator');
  assert.match(addons,/applyMemberCredit\(s,invoice\)/,'and applies the member\'s credit to it');
});
