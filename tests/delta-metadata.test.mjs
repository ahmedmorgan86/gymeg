import {test} from 'node:test';import assert from 'node:assert/strict';
const {deltaMetadata}=await import('../app/lib/workspace-packet.ts');
const {applyWorkspaceDeltas}=await import('../app/lib/workspace-sync.ts');
const meta=()=>({settings:{name:'Gym',timezone:'Africa/Cairo',paymentGateway:{paymobSecretKeyEnc:'SEALED',paymobHmacSecretEnc:'SEALED2',enabled:true},receptionGrants:{u1:['visit.add'],u2:['payment.add']}},branches:[{id:'b1'},{id:'b2'}],
  engagement:{consents:[{member:'m1',branch:'b1',enabled:true},{member:'m2',branch:'b2',enabled:true}],sms:[{id:'s1',branch:'b1'},{id:'s2',branch:'b2'}],tickets:[],devices:[],deviceEvents:[]},
  financeBook:{expenses:[{branch:'b1'},{branch:'b2'}],purchases:[],supplierPayments:[],shifts:[],movements:[]},members:[{id:'leak'}]});
const ctx=(role,branches)=>({role,branches,tenantId:'tenant:x',owner:'tenant:x',support:false,user:{userId:'u1',displayName:'U'},license:null});
test('owner sees full engagement, gateway secrets are stripped, collections never travel',()=>{
  const out=deltaMetadata(meta(),ctx('owner',null));
  assert.equal(out.engagement.sms.length,2);assert.ok(!('members' in out));
  assert.equal(out.settings.paymentGateway.paymobSecretKeyEnc,undefined);assert.equal(out.settings.paymentGateway.hasPaymobSecret,true);
});
test('branch-limited manager only receives own-branch engagement and finance rows',()=>{
  const out=deltaMetadata(meta(),ctx('manager',['b1']));
  assert.deepEqual(out.engagement.sms.map(x=>x.id),['s1']);assert.equal(out.engagement.consents.length,1);assert.equal(out.financeBook.expenses.length,1);assert.deepEqual(out.branches.map(b=>b.id),['b1']);
});
test('reception receives no engagement or finance book and only its own grants',()=>{
  const out=deltaMetadata(meta(),ctx('reception',['b1']));
  assert.ok(!('engagement' in out));assert.ok(!('financeBook' in out));assert.deepEqual(Object.keys(out.settings.receptionGrants),['u1']);
});
test('garbage metadata sends nothing',()=>{assert.deepEqual(deltaMetadata(null,ctx('owner',null)),{});assert.deepEqual(deltaMetadata([],ctx('owner',null)),{});});
test('client applies an engagement metadata delta (the follow-up page refresh bug)',()=>{
  const prev={revision:10,state:{settings:{name:'Gym'},members:[],engagement:{consents:[],sms:[],tickets:[],devices:[],deviceEvents:[]}}};
  const next=applyWorkspaceDeltas(prev,[{id:'e',revision:11,eventType:'metadata.update',payload:{engagement:{consents:[{member:'m1',branch:'b1',enabled:true}],sms:[{id:'s1',branch:'b1',status:'draft'}],tickets:[],devices:[],deviceEvents:[]}}}]);
  assert.equal(next.revision,11);assert.equal(next.state.engagement.sms[0].status,'draft');assert.equal(next.state.engagement.consents.length,1);assert.equal(next.state.settings.name,'Gym');
  const merged=applyWorkspaceDeltas(prev,[{id:'e',revision:12,eventType:'metadata.update',payload:{settings:{name:'New'}}}]);assert.equal(merged.state.settings.name,'New');assert.equal(merged.state.engagement.sms.length,0);
  const skip=applyWorkspaceDeltas(prev,[{id:'e',revision:13,eventType:'metadata.update',payload:{members:[{id:'x'}]}}]);assert.equal(skip.state.members.length,0,'collections are never taken from metadata');
});
