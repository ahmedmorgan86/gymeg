// A payment has to say who took it and when, and a void has to say who voided it, when and why.
// Before this, a payment row carried only the day: two staff taking payments for one member on one
// day were indistinguishable, and "who took the 500" could only be guessed from the event feed.
// Rows written before the change keep no actor, and the honest answer for them is "unknown".
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {emptyState,applyOperation,paymentAttribution} from '../app/lib/domain.ts';

const now='2026-12-21T11:00:00Z';

function club(){
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  s.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  return s;
}

test('a payment records who took it and the full time, not only the day',()=>{
  const next=applyOperation(club(),{type:'payment.add',branch:'main',id:'m1',minor:50000,method:'cash'},now,'Sara Reception',randomUUID);
  const p=next.payments.at(-1);
  assert.equal(p.createdBy,'Sara Reception');
  assert.equal(p.at,now);
  assert.equal(p.day,'2026-12-21');
  assert.deepEqual(paymentAttribution(p),{by:'Sara Reception',at:now,unknown:false});
});

test('two staff, one member, one day: the rows are told apart',()=>{
  let s=applyOperation(club(),{type:'payment.add',branch:'main',id:'m1',minor:50000,method:'cash'},now,'Sara Reception',randomUUID);
  s=applyOperation(s,{type:'payment.add',branch:'main',id:'m1',minor:50000,method:'card'},now,'Mona Reception',randomUUID);
  const who=s.payments.map(p=>paymentAttribution(p).by);
  assert.deepEqual(who,['Sara Reception','Mona Reception']);
  assert.equal(new Set(s.payments.map(p=>p.id)).size,2);
});

test('a void keeps the actor, the time and the reason on the row',()=>{
  let s=applyOperation(club(),{type:'payment.add',branch:'main',id:'m1',minor:50000,method:'cash'},now,'Sara Reception',randomUUID);
  const id=s.payments[0].id;
  s=applyOperation(s,{type:'payment.void',branch:'main',id,reason:'cash counted twice'},'2026-12-21T13:30:00Z','Owner',randomUUID);
  const p=s.payments[0];
  assert.equal(p.voided,true);
  assert.equal(p.voidedBy,'Owner');
  assert.equal(p.voidedAt,'2026-12-21T13:30:00Z');
  assert.equal(p.voidReason,'cash counted twice');
  // The payment keeps its own attribution through the void.
  assert.equal(p.createdBy,'Sara Reception');
});

test('a row written before this change reports unknown instead of guessing an actor',()=>{
  const legacy={id:'p-old',member:'m1',minor:50000,day:'2026-12-01',method:'cash',voided:false,branch:'main'};
  assert.deepEqual(paymentAttribution(legacy),{by:null,at:null,unknown:true});
  // An empty or blank actor is not a person either.
  assert.equal(paymentAttribution({...legacy,createdBy:'   '}).unknown,true);
});

test('the invoice payment path records the same two fields',()=>{
  const source=readFileSync(new URL('../app/lib/extensions.ts',import.meta.url),'utf8');
  const line=source.split('\n').find(l=>l.includes("case 'invoice.pay'"));
  assert.ok(line,'the invoice payment case is still there');
  assert.match(line,/createdBy:actor\|\|null/);
  assert.match(line,/at:now/);
});

test('the split is frozen when the money is taken, so a closed month cannot change',async ()=>{
  const {paymentBreakdown}=await import('../app/lib/member-ledger.ts');
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  s.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s.plans=[{id:'p1',name:'Monthly',days:30,visits:null,minor:50000,branch:'main',archived:false}];
  // 10 November: 500 taken as advance (creditable, no invoice to settle).
  let next=applyOperation(s,{branch:'main',type:'payment.add',id:'m1',minor:50000,method:'cash'},'2026-11-10T10:00:00Z','Sara Reception',randomUUID);
  const advance=next.payments.at(-1);
  assert.deepEqual(paymentBreakdown(next,advance),{membership:0,coaching:0,credit:50000},'November reads it as advance');
  // December: the credit is spent on a renewal, which used to rewrite November's column.
  next=applyOperation(next,{branch:'main',type:'plan.assign',id:'m1',plan:'p1',start:'2026-12-20',paid:0,method:'cash'},'2026-12-20T10:00:00Z','Sara Reception',randomUUID);
  const before=paymentBreakdown(next,next.payments.find(p=>p.id===advance.id));
  assert.deepEqual(before,{membership:0,coaching:0,credit:50000},'the November split is unchanged after the December renewal');
});
