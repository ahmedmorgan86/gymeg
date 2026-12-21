// A closed cash day is closed. The drawer changing after the close means the recorded variance is
// wrong: on the old code, 500 collected, day closed at 500 counted 500, variance 0, then a 200 cash
// payment was accepted - the day's cash became 700 while the close still said expected 500 and
// variance 0. An expense on the same day was already refused; a collection was not.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

const now='2026-12-21T10:00:00Z';
const today='2026-12-21';

function club(){
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  // The demo finance book refers to branches this test does not create; start it empty.
  s.financeBook={expenses:[],purchases:[],supplierPayments:[],shifts:[],movements:[],cashMovements:[]};
  s.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s.plans=[{id:'p1',name:'Monthly',days:30,visits:null,minor:50000,branch:'main',archived:false}];
  s.addons=[{id:'a1',name:'Sauna',category:'extra',minor:10000,branch:'main',archived:false}];
  s.cashClosures=[{id:'c1',branch:'main',day:today,expected:50000,actual:50000,at:now}];
  return s;
}
const run=(s,op)=>applyOperation(s,{branch:'main',...op},now,'Sara Reception',randomUUID);

test('a cash collection into a closed day is refused',()=>{
  assert.throws(()=>run(club(),{type:'payment.add',id:'m1',minor:20000,method:'cash'}),/transition|closed/i);
});

test('a card collection into a closed day is not a drawer movement, so it is allowed',()=>{
  const next=run(club(),{type:'payment.add',id:'m1',minor:20000,method:'card'});
  assert.equal(next.payments.length,1);
});

test('a plan paid in cash into a closed day is refused, and in card it is not',()=>{
  assert.throws(()=>run(club(),{type:'plan.assign',id:'m1',plan:'p1',start:today,paid:50000,method:'cash'}),/transition|closed/i);
  const next=run(club(),{type:'plan.assign',id:'m1',plan:'p1',start:today,paid:50000,method:'card'});
  assert.equal(next.invoices.length,1);
});

test('an add-on paid in cash into a closed day is refused',()=>{
  assert.throws(()=>run(club(),{type:'addon.sell',id:'a1',member:'m1',paid:10000,method:'cash'}),/transition|closed/i);
});
