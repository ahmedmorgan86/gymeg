import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});

const {emptyState} = await import('../app/lib/domain.ts');
const {partialState,hotPlan}=await import('../app/lib/hot-op-plans.ts');
const {splitState,entityChanges}=await import('../app/lib/entity-state.ts');

const hotRoute=readFileSync(new URL('../app/lib/hot-route.ts',import.meta.url),'utf8');
const plans=readFileSync(new URL('../app/lib/hot-op-plans.ts',import.meta.url),'utf8');
const domain=readFileSync(new URL('../app/lib/domain.ts',import.meta.url),'utf8');

// A hot operation (visit.add / payment.add / visit.exit) reads only a slice of the club, and the
// slice leaves out products, stockLots and shopSales on purpose. The write that follows may only
// ever delete what it read: on 26 December 2026 Morgan Club lost all four products while its six
// stock lots and six sales stayed behind, so these tests hold the rule that makes that impossible
// from this path - a reception or coach session saving a visit can never cost a club its stock.

function club(){
  const s=emptyState(),b=s.branches[0].id;
  s.members=[{id:'m1',branch:b,name:'M',phone:'011',joined:'2026-01-01',expires:'2027-12-31',demo:false,archived:false,consent:true,card:'C1'}];
  s.plans=[{id:'p1',branch:b,name:'Monthly',days:30,visits:null,minor:100000,archived:false}];
  s.products=[{id:'sample-full-'+b+'-product-0',branch:b,name:'Whey',sku:'S1',category:'protein',price:180000,lowStock:10,archived:false}];
  s.stockLots=[{id:'lot1',branch:b,product:'sample-full-'+b+'-product-0',supplier:'',batch:'B1',expires:'2027-01-01',received:10,remaining:10,cost:1,at:'2026-12-01T00:00:00.000Z'}];
  s.shopSales=[{id:'sale1',branch:b,at:'2026-12-02T00:00:00.000Z',member:null,method:'cash',lines:[],total:0,voided:false,reason:'',returns:[],demo:true}];
  return {s,b};
}

test('the hot slice leaves products, stock lots and sales out on purpose', () => {
  const {s,b}=club();
  const plan=hotPlan({type:'visit.add',branch:b,id:'m1'});
  assert.deepEqual(plan,{branch:b,member:'m1'},'a visit.add on a member is a planned hot operation');
  const slice=partialState(s,plan);
  assert.equal(slice.products.length,0);
  assert.equal(slice.stockLots.length,0);
  assert.equal(slice.shopSales.length,0);
  assert.equal(s.products.length,1,'and the full state it came from is untouched');
});

test('a save built on the hot slice can only delete what the slice read', () => {
  const {s,b}=club();
  const slice=partialState(s,hotPlan({type:'visit.add',branch:b,id:'m1'}));
  const next=structuredClone(slice);
  next.visits.push({id:'v1',member:'m1',branch:b,day:'2026-12-26',at:'2026-12-26T08:00:00.000Z',periodId:null});
  const {removed}=entityChanges(splitState(slice).entities,splitState(next).entities);
  const stock=removed.filter(r=>['products','stockLots','shopSales'].includes(r.collection));
  assert.deepEqual(stock,[],'nothing outside the slice is deleted');
  assert.ok(removed.every(r=>['visits','payments','invoices','members','plans','shifts','receipts'].includes(r.collection)),'every removal names a collection the slice actually read');
});

test('the failure mode this test exists to catch: the full state as the diff base', () => {
  const {s,b}=club();
  const slice=partialState(s,hotPlan({type:'visit.add',branch:b,id:'m1'}));
  const next=structuredClone(slice);
  next.visits.push({id:'v1',member:'m1',branch:b,day:'2026-12-26',at:'2026-12-26T08:00:00.000Z',periodId:null});
  // Passing the club instead of the slice as `current` is exactly the mistake that empties a shop.
  const {removed}=entityChanges(splitState(s).entities,splitState(next).entities);
  const lost=removed.map(r=>r.collection);
  assert.ok(lost.includes('products'),'the products would be deleted');
  assert.ok(lost.includes('stockLots'),'and the lots');
  assert.ok(lost.includes('shopSales'),'and the sales');
});

test('the hot route hands the slice to persist, and refuses a coach before it writes', () => {
  assert.match(hotRoute,/persistSpace\(i\.owner,\{state:hot\.state,revision:hot\.revision\},state/,'the diff base is the hot slice, never the full club');
  assert.match(hotRoute,/if\(i\.role==='coach'\)return null/,'a coach falls back to the full path, which reads everything it deletes');
  assert.match(hotRoute,/if\(!receptionPermitted\(i\.role as never,i\.operation\.type,hot\.state\.settings\.receptionGrants\?\.\[i\.userId\]\)\)return null/,'a reception session is held to the same permission check as the full path');
  assert.match(plans,/for\(const c of \['classes','pulse','events','receipts','announcements','products','stockLots','shopSales'/,'the blanked list is the documented one, so a change to it is reviewed here');
});

test('a demo clear leaves an event behind', () => {
  // It removed members, their invoices, visits and payments and logged nothing: on 26 December the
  // activity log held 596 events and not one of them was a clear (domain.ts, demo.clear).
  assert.match(domain,/kind:"demo\.clear",subject:"workspace",actor,branch:op\.branch/,'the clear records who ran it and how much it removed');
});
