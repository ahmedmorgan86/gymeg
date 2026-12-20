import {test} from 'node:test';import assert from 'node:assert/strict';
import {emptyState} from '../app/lib/domain.ts';
import {branchMembers,clubMembers,scopeLabel,expiringSoonMembers,renewalAttention,pulseProposals,outstandingForScope,REAL_SCOPE} from '../app/lib/member-scope.ts';

const today='2026-12-20';
const member=(id,over={})=>({id,name:id,phone:'',joined:'2026-11-01',expires:'2027-01-15',demo:false,archived:false,branch:'main',consent:false,...over});
function club(){
 const s=emptyState();
 s.branches.push({id:'second',name:'Second'});
 s.members=[
  member('real-active'),
  member('real-soon',{expires:'2026-12-25'}),
  member('real-today',{expires:today}),
  member('real-expired',{expires:'2026-12-19'}),
  member('real-awaiting',{awaitingSubscription:true,expires:'2026-12-22'}),
  member('demo-soon',{demo:true,expires:'2026-12-24'}),
  member('archived-soon',{archived:true,expires:'2026-12-24'}),
  member('other-branch',{branch:'second',expires:'2026-12-24'}),
 ];
 s.invoices=[
  {id:'i1',member:'real-active',title:'x',total:10000,due:today,branch:'main',allocations:[],voided:false},
  {id:'i2',member:'demo-soon',title:'x',total:20000,due:today,branch:'main',allocations:[],voided:false},
  {id:'i3',member:'archived-soon',title:'x',total:40000,due:today,branch:'main',allocations:[],voided:false},
  {id:'i4',member:'other-branch',title:'x',total:80000,due:today,branch:'second',allocations:[],voided:false},
  {id:'i5',member:'real-active',title:'x',total:160000,due:today,branch:'main',allocations:[],voided:true},
 ];
 s.pulse=[
  {id:'p1',member:'real-active',branch:'main',status:'proposed',rule:'renewal'},
  {id:'p2',member:'archived-soon',branch:'main',status:'proposed',rule:'renewal'},
  {id:'p3',member:'real-soon',branch:'main',status:'approved',rule:'renewal'},
  {id:'p4',member:'other-branch',branch:'second',status:'proposed',rule:'renewal'},
 ];
 return s;
}

test('each named scope returns its declared count, so 9/14/17/22/32 stop colliding',()=>{
 const s=club();
 assert.equal(branchMembers(s,'main',REAL_SCOPE).length,5);
 assert.equal(branchMembers(s,'main',{demo:true}).length,6);
 assert.equal(branchMembers(s,'main',{demo:true,archived:true}).length,7);
 assert.equal(clubMembers(s,REAL_SCOPE).length,6);
 assert.equal(clubMembers(s,{demo:true}).length,7);
 assert.equal(clubMembers(s,{demo:true,archived:true}).length,8);
});

test('scope labels name branch, demo and archived so different numbers read differently',()=>{
 assert.equal(scopeLabel(false,REAL_SCOPE),'All branches · demo excluded · archived excluded');
 assert.equal(scopeLabel(true,{demo:true,archived:true,branchName:'الفرع الرئيسي'}),'الفرع الرئيسي · شامل التجريبي · شامل المؤرشف');
});

test('expiring soon is one definition: live, ends today through 7 days, nothing else',()=>{
 const s=club();
 const soon=expiringSoonMembers(s,branchMembers(s,'main',REAL_SCOPE),today).map(m=>m.id);
 assert.deepEqual(soon.sort(),['real-soon','real-today']);
});

test('renewal attention is the work list: awaiting, expired and expiring, never archived',()=>{
 const s=club();
 const list=renewalAttention(branchMembers(s,'main',{demo:true,archived:true}),today).map(m=>m.id);
 assert.deepEqual(list,['real-expired','real-today','real-awaiting','demo-soon','real-soon']);
});

test('pulse proposals count only proposed, this branch, member not archived',()=>{
 const s=club();
 assert.deepEqual(pulseProposals(s,'main').map(p=>p.id),['p1']);
});

test('outstanding money follows the declared scope and ignores voided invoices',()=>{
 const s=club();
 assert.equal(outstandingForScope(s,{...REAL_SCOPE,branch:'main'}),10000);
 assert.equal(outstandingForScope(s,{branch:'main',demo:true,archived:true}),70000);
 assert.equal(outstandingForScope(s,REAL_SCOPE),90000);
 assert.equal(outstandingForScope(s,{branch:'main',demo:true,archived:true,member:'real-active'}),10000);
});
