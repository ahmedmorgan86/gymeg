import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {reconcileReferences} from '../app/lib/reference-integrity.ts';
import {validateCompetitions} from '../app/lib/competitions.ts';

const now='2026-12-25T08:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'operator',randomUUID);
const member=(s,extra={})=>op(s,'member.save',{name:'Sara Ali',phone:'01000000001',joined:'2026-12-01',expires:'2027-01-01',...extra});

test('a competition result on a deleted member does not lock the club',()=>{
  let s=member(emptyState());
  const id=s.members.at(-1).id;
  s.competitions={
    events:[{id:'e1',branch:'main',name:'Cup',sport:'Karate',date:'2026-12-20',location:'',archived:false}],
    results:[{id:'r1',branch:'main',event:'e1',member:id,division:'A',rank:1,note:''}],
  };
  assert.doesNotThrow(()=>validateCompetitions(s));
  s.members=s.members.filter(m=>m.id!==id);
  assert.equal(reconcileReferences(s),1);
  assert.equal(s.competitions.results.length,0);
  assert.doesNotThrow(()=>validateCompetitions(s));
  s=op(s,'member.save',{name:'Omar Ali',phone:'01000000002',joined:'2026-12-01',expires:'2027-01-01'});
  assert.equal(s.members.length,1);
});

test('a result whose event is gone is dropped, and a live one is kept',()=>{
  let s=member(emptyState());
  const id=s.members.at(-1).id;
  s.competitions={
    events:[{id:'e1',branch:'main',name:'Cup',sport:'Karate',date:'2026-12-20',location:'',archived:false}],
    results:[
      {id:'r1',branch:'main',event:'e1',member:id,division:'A',rank:1,note:''},
      {id:'r2',branch:'main',event:'gone',member:id,division:'A',rank:2,note:''},
    ],
  };
  assert.equal(reconcileReferences(s),1);
  assert.deepEqual(s.competitions.results.map(r=>r.id),['r1']);
});

test('money rows are never dropped: a paid month stays',()=>{
  const s=emptyState();
  s.hr={employees:[],attendance:[],leaves:[],adjustments:[],payroll:[
    {id:'paid1',branch:'main',employee:'gone',status:'paid'},
    {id:'draft1',branch:'main',employee:'gone',status:'draft'},
  ]};
  assert.equal(reconcileReferences(s),1);
  assert.deepEqual(s.hr.payroll.map(p=>p.id),['paid1']);
});

test('reconciling twice changes nothing the second time',()=>{
  const s=emptyState();
  s.competitions={events:[],results:[{id:'r1',branch:'main',event:'gone',member:'gone',division:'A',rank:1,note:''}]};
  assert.equal(reconcileReferences(s),1);
  assert.equal(reconcileReferences(s),0);
  assert.equal(s.competitions.results.length,0);
});

test('a live club is untouched',()=>{
  let s=member(emptyState());
  const id=s.members.at(-1).id;
  s.competitions={
    events:[{id:'e1',branch:'main',name:'Cup',sport:'Karate',date:'2026-12-20',location:'',archived:false}],
    results:[{id:'r1',branch:'main',event:'e1',member:id,division:'A',rank:1,note:''}],
  };
  assert.equal(reconcileReferences(s),0);
  assert.equal(s.competitions.results.length,1);
  assert.doesNotThrow(()=>validateCompetitions(s));
});

test('a money row with a dangling reference stays, and the owner gets one line',()=>{
  let s=member(emptyState());
  s.financeBook={expenses:[{id:'e1',branch:'gone',minor:500,voided:false,category:'rent',day:'2026-12-20',at:now,title:'x',actor:'operator',method:'cash',reason:''}],purchases:[],supplierPayments:[],shifts:[],movements:[],periods:[],stockLosses:[],purchaseReturns:[]};
  assert.equal(reconcileReferences(s),0);
  // the expense is not dropped
  assert.equal(s.financeBook.expenses.length,1);
  // and the club still writes
  s=op(s,'member.save',{name:'Omar Ali',phone:'01000000002',joined:'2026-12-01',expires:'2027-01-01'});
  assert.equal(s.members.length,2);
  assert.equal(s.settings.reviewQueue.length,1);
  assert.equal(s.settings.reviewQueue[0].kind,'expenses');
  assert.equal(s.settings.reviewQueue[0].id,'e1');
  // the queue changes no money total
  assert.equal(s.financeBook.expenses.reduce((n,x)=>n+x.minor,0),500);
});

test('the review queue does not grow a second line for the same row',()=>{
  const s=member(emptyState());
  s.financeBook={expenses:[{id:'e1',branch:'gone',minor:500,voided:false,category:'rent',day:'2026-12-20',at:now,title:'x',actor:'operator',method:'cash',reason:''}],purchases:[],supplierPayments:[],shifts:[],movements:[],periods:[],stockLosses:[],purchaseReturns:[]};
  reconcileReferences(s);
  reconcileReferences(s);
  assert.equal(s.settings.reviewQueue.length,1);
});
