import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coachAllowedOp,coachLink,coachReadableMembers,coachScope} from '../app/lib/coach-scope.ts';
import {permitted,receptionPermitted} from '../app/lib/access.ts';
import {packet} from '../app/lib/workspace-packet.ts';

const coach={id:'c1',name:'Coach One',phone:'',notes:'',branch:'b1',archived:false};

function gymState(overrides={}){
  return {
    schema:1,
    branches:[{id:'b1',name:'Main'}],
    members:[
      {id:'m1',name:'Assigned member',phone:'1',joined:'2026-01-01',expires:'2026-12-31',demo:false,archived:false,branch:'b1',consent:true,health:{birthDate:'1990-01-01',height:180,consentedAt:'2026-01-01T00:00:00.000Z'},measurements:[{day:'2026-12-01',weight:80,waist:null,note:''}]},
      {id:'m2',name:'Class member',phone:'2',joined:'2026-01-01',expires:'2026-12-31',demo:false,archived:false,branch:'b1',consent:true},
      {id:'m3',name:'Someone else',phone:'3',joined:'2026-01-01',expires:'2026-12-31',demo:false,archived:false,branch:'b1',consent:true},
    ],
    coaches:[coach],
    coachOffers:[{id:'o1',coach:'c1',branch:'b1',archived:false,name:'PT',price:1000,coachBps:5000}],
    coachPayouts:[{id:'pay1',coach:'c1',branch:'b1',amount:500}],
    coaching:[{id:'co1',coach:'c1',member:'m2',branch:'b1',title:'PT'}],
    classes:[{id:'k1',coach:'Coach One',members:['m2'],branch:'b1',cancelled:false,charges:[{member:'m2',invoice:'i1',minor:100}]},{id:'k2',coach:'Other coach',members:['m3'],branch:'b1',cancelled:false}],
    programs:[{id:'pr1',name:'Strength',branch:'b1',archived:false,days:[{name:'A',rest:false,exercises:[]}],category:'strength',level:'all',notes:''}],
    trainingAssignments:[
      {id:'a1',member:'m1',program:'pr1',start:'2026-12-01',end:null,notes:'',active:true,branch:'b1',coach:'c1'},
      {id:'a2',member:'m3',program:'pr1',start:'2026-12-01',end:null,notes:'',active:true,branch:'b1',coach:'c9'},
    ],
    trainingSessions:[{id:'s1',assignment:'a1',day:0,date:'2026-12-02',note:'',branch:'b1'},{id:'s2',assignment:'a2',day:0,date:'2026-12-02',note:'',branch:'b1'}],
    payments:[{id:'p1',member:'m1',minor:5000,day:'2026-12-01',method:'cash',voided:false,branch:'b1'}],
    invoices:[{id:'i1',member:'m1',title:'Plan',total:5000,due:'2026-12-01',branch:'b1',allocations:[],voided:false}],
    plans:[{id:'pl1',name:'Monthly',days:30,visits:null,minor:5000,branch:'b1',archived:false}],
    visits:[{id:'v1',member:'m1',day:'2026-12-01',at:'2026-12-01T10:00:00.000Z',branch:'b1'}],
    shifts:[],announcements:[],cashClosures:[],suppliers:[],products:[],stockLots:[],shopSales:[],pulse:[],events:[],followUps:[],receipts:[],
    community:{posts:[{id:'post1',branch:'b1',enabled:true,title:'t',body:'b',publishAt:'2026-01-01T00:00:00.000Z'}],messages:[{id:'msg1',branch:'b1',member:'m1',side:'member',text:'hi',at:'2026-12-01T10:00:00.000Z'}]},
    settings:{name:'Morgan Club',timezone:'Africa/Cairo',currency:'EGP',coachLinks:{'user-coach':'c1'},receptionGrants:{'user-reception':['payment.add']},paymentGateway:{enabled:true,provider:'paymob'}},
    ...overrides,
  };
}

const coachContext={owner:'tenant:t1',tenantId:'t1',user:{userId:'user-coach',displayName:'Coach'},role:'coach',branches:['b1'],license:null};

test('a coach may only run training operations',()=>{
  for(const type of ['training.save','training.assign','training.complete','training.stop','training.archive'])assert.equal(coachAllowedOp(type),true,type);
  for(const type of ['payment.add','member.save','member.health','coach.payout','settings.save','visit.add','reception.permissions','training.unknown'])assert.equal(coachAllowedOp(type),false,type);
  assert.equal(permitted('coach','training.assign'),true);
  assert.equal(permitted('coach','payment.add'),false);
  assert.equal(receptionPermitted('coach','training.complete',['payment.add']),true);
  assert.equal(receptionPermitted('coach','payment.add',['payment.add']),false);
});

test('coach scope covers assigned members, coaching clients and his classes',()=>{
  const scope=coachScope(gymState(),'c1');
  assert.deepEqual([...scope.memberIds].sort(),['m1','m2']);
  assert.deepEqual([...scope.classIds],['k1']);
  assert.deepEqual([...scope.assignmentIds].sort(),['a1']);
  assert.equal(coachLink(gymState(),'user-coach'),'c1');
  assert.equal(coachLink(gymState(),'user-other'),undefined);
});

test('a coach packet carries only his members, their health records and his training data',()=>{
  const pkt=packet({state:gymState(),revision:7},coachContext);
  assert.equal(pkt.role,'coach');
  assert.deepEqual(pkt.state.members.map(m=>m.id).sort(),['m1','m2']);
  assert.deepEqual(pkt.state.members.find(m=>m.id==='m1').health,{birthDate:'1990-01-01',height:180,consentedAt:'2026-01-01T00:00:00.000Z'});
  assert.equal(pkt.state.members.find(m=>m.id==='m1').measurements.length,1);
  assert.deepEqual(pkt.state.trainingAssignments.map(a=>a.id),['a1']);
  assert.deepEqual(pkt.state.trainingSessions.map(s=>s.id),['s1']);
  assert.deepEqual(pkt.state.classes.map(c=>c.id),['k1']);
  assert.equal(pkt.state.classes[0].charges,undefined);
  assert.deepEqual(pkt.state.coaches.map(c=>c.id),['c1']);
  assert.deepEqual(pkt.state.coachOffers,[]);
  assert.deepEqual(pkt.state.coachPayouts,[]);
  assert.deepEqual(pkt.state.payments,[]);
  assert.deepEqual(pkt.state.invoices,[]);
  assert.deepEqual(pkt.state.plans,[]);
  assert.deepEqual(pkt.state.visits,[]);
  assert.equal(pkt.state.community,undefined);
  assert.equal(pkt.state.settings.paymentGateway,undefined);
  assert.equal(pkt.state.settings.receptionGrants,undefined);
  assert.equal(pkt.state.settings.coachLinks,undefined);
  assert.equal(pkt.admin,false);
});

test('an unlinked coach account sees no members at all',()=>{
  const pkt=packet({state:gymState({settings:{name:'Morgan Club',timezone:'Africa/Cairo',currency:'EGP'}}),revision:7},coachContext);
  assert.deepEqual(pkt.state.members,[]);
  assert.deepEqual(pkt.state.trainingAssignments,[]);
  assert.deepEqual(pkt.state.classes,[]);
});

test('owner and manager packets keep money and full member lists',()=>{
  const pkt=packet({state:gymState(),revision:7},{...coachContext,role:'owner',user:{userId:'user-owner',displayName:'Owner'}});
  assert.equal(pkt.state.members.length,3);
  assert.equal(pkt.state.payments.length,1);
  assert.equal(pkt.state.coachPayouts.length,1);
  assert.equal(pkt.state.members.find(m=>m.id==='m1').health.height,180);
});

test('coachReadableMembers admits a linked coach to his own members only',()=>{
  const state=gymState();
  const scope=coachReadableMembers(state,'user-coach');
  assert.ok(scope);
  assert.deepEqual([...scope].sort(),['m1','m2']);
  assert.equal(scope.has('m3'),false);
});

test('coachReadableMembers is null for an account with no linked coach record',()=>{
  assert.equal(coachReadableMembers(gymState(),'user-other'),null);
  // a link pointing at a coach record that no longer exists must not open any member
  const orphan=gymState({settings:{...gymState().settings,coachLinks:{'user-coach':'gone'}}});
  assert.equal(coachReadableMembers(orphan,'user-coach'),null);
});

test('A discard is reachable from reception and management, never from a coach session',()=>{
  assert.equal(receptionPermitted('owner','visit.discard'),true);
  assert.equal(receptionPermitted('manager','visit.discard'),true);
  assert.equal(receptionPermitted('reception','visit.discard',['visit.discard']),true);
  assert.equal(receptionPermitted('reception','visit.discard',[]),false,'a grant is still required');
  assert.equal(receptionPermitted('coach','visit.discard',['visit.discard']),false,'a coach session can never discard a scan');
});
