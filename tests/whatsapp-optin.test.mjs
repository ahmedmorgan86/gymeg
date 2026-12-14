import test from 'node:test';
import assert from 'node:assert/strict';
import {optInCounts,optInGroups,optInShown,optInStateOf} from '../app/lib/whatsapp-optin.ts';

const m=(id,extra={})=>({id,name:id,phone:'01000000000',branch:'main',joined:'2026-01-01',expires:'2026-12-31',...extra});
const state={members:[
 m('member-yes',{whatsapp:{enabled:true,at:'2026-12-01T10:00:00Z',actor:'member'}}),
 m('staff-yes',{whatsapp:{enabled:true,at:'2026-12-01T10:00:00Z',actor:'staff'}}),
 m('member-no',{whatsapp:{enabled:false,at:'2026-12-02T10:00:00Z',actor:'member'}}),
 m('staff-no',{whatsapp:{enabled:false,at:'2026-12-02T10:00:00Z',actor:'staff'}}),
 m('no-actor-no',{whatsapp:{enabled:false,at:'2026-12-02T10:00:00Z'}}),
 m('silent'),
 m('archived',{archived:true}),
 m('demo',{demo:true}),
 m('other-branch',{branch:'second'}),
]};

test('a recorded answer is not the member\'s own answer',()=>{
 const g=optInGroups(state,'main');
 assert.deepEqual(g.agreed.map(x=>x.id),['member-yes']);
 assert.deepEqual(g.staffYes.map(x=>x.id),['staff-yes']);
 assert.deepEqual(g.refused.map(x=>x.id),['member-no'],'only the member saying no is a refusal');
 assert.deepEqual(g.staffNo.map(x=>x.id),['staff-no','no-actor-no'],'a no with no actor is not the member speaking');
 assert.deepEqual(g.never.map(x=>x.id),['silent']);
 assert.deepEqual(optInCounts(g),{agreed:1,staffYes:1,staffNo:2,refused:1,never:1,total:6});
});

test('archived, demo and other-branch members are not counted at all',()=>{
 const ids=optInGroups(state,'main').live.map(x=>x.id);
 assert.ok(!ids.includes('archived')&&!ids.includes('demo')&&!ids.includes('other-branch'));
});

test('the filter shows exactly one fact, and "all" shows every live member',()=>{
 const g=optInGroups(state,'main');
 assert.deepEqual(optInShown(g,'agreed').map(x=>x.id),['member-yes']);
 assert.deepEqual(optInShown(g,'staffYes').map(x=>x.id),['staff-yes']);
 assert.deepEqual(optInShown(g,'staffNo').map(x=>x.id),['staff-no','no-actor-no']);
 assert.deepEqual(optInShown(g,'refused').map(x=>x.id),['member-no']);
 assert.deepEqual(optInShown(g,'never').map(x=>x.id),['silent']);
 assert.equal(optInShown(g,'all').length,6);
});

test('a member whose consent was never written is never counted as agreed',()=>{
 const g=optInGroups({members:[m('blank',{whatsapp:undefined}),m('empty',{whatsapp:{}})]},'main');
 assert.equal(g.agreed.length,0,'an empty consent object is not a yes');
 assert.equal(g.never.length,2);
 assert.equal(optInStateOf(m('blank')),'never');
});
