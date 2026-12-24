import {test} from 'node:test';import assert from 'node:assert/strict';
import {collectionsIn,MONEY_SCOPE} from '../app/lib/collections.ts';

// The collections ring on Start here compares this month's collections to last month's.
// The current-month figure was scoped to the branch on screen and last month's was not, so a
// two-branch club compared one branch against both and the ring read low. Morgan Club never
// showed it: its demo branch had no November sales.
// The fixture is a hand-built state (payments carry their split) so the test measures the
// scope argument itself, not the shape of a real club.

const pay=(id,member,branch,day,minor)=>({id,member,branch,day,minor,method:'cash',voided:false,split:{membership:minor,coaching:0,advance:0}});
const state=()=>({
  branches:[{id:'main'},{id:'b2'}],
  members:[{id:'m1',branch:'main',demo:false,archived:false},{id:'m2',branch:'b2',demo:false,archived:false}],
  payments:[
    pay('p1','m1','main','2026-11-10',100000),
    pay('p2','m2','b2','2026-11-12',500000),
    pay('p3','m1','main','2026-12-05',200000),
  ],
  shopSales:[],
});
const day=(at)=>at.slice(0,10);

test('last month collections on the branch on screen exclude the other branch',()=>{
  const s=state();
  const both=collectionsIn(s,d=>d.startsWith('2026-11'),day).total;
  const main=collectionsIn(s,d=>d.startsWith('2026-11'),day,{...MONEY_SCOPE,branch:'main'}).total;
  assert.equal(both,600000,'both branches: 1,000.00 + 5,000.00');
  assert.equal(main,100000,'main only: 1,000.00');
});

test('the ring ratio uses the same scope on both sides',()=>{
  const s=state();
  const month=collectionsIn(s,d=>d.startsWith('2026-12'),day,{...MONEY_SCOPE,branch:'main'}).total;
  const prevScoped=collectionsIn(s,d=>d.startsWith('2026-11'),day,{...MONEY_SCOPE,branch:'main'}).total;
  const prevUnscoped=collectionsIn(s,d=>d.startsWith('2026-11'),day).total;
  assert.equal(Math.round(month/prevScoped*100),200,'2,000.00 against 1,000.00 = 200%');
  assert.equal(Math.round(month/prevUnscoped*100),33,'2,000.00 against 6,000.00 = 33% (the old reading)');
});
