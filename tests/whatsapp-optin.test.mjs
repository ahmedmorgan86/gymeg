import test from 'node:test';
import assert from 'node:assert/strict';
import {optInCounts,optInGroups,optInShown} from '../app/lib/whatsapp-optin.ts';

const m=(id,extra={})=>({id,name:id,phone:'01000000000',branch:'main',joined:'2026-01-01',expires:'2026-12-31',...extra});
const state={members:[
 m('yes',{whatsapp:{enabled:true,at:'2026-12-01T10:00:00Z',actor:'member'}}),
 m('staff-yes',{whatsapp:{enabled:true,at:'2026-12-01T10:00:00Z',actor:'staff'}}),
 m('no',{whatsapp:{enabled:false,at:'2026-12-02T10:00:00Z',actor:'member'}}),
 m('silent'),
 m('archived',{archived:true}),
 m('demo',{demo:true}),
 m('other-branch',{branch:'second'}),
]};

test('consent has three states and never-asked is not a no',()=>{
 const g=optInGroups(state,'main');
 assert.deepEqual(g.agreed.map(x=>x.id),['yes','staff-yes']);
 assert.deepEqual(g.refused.map(x=>x.id),['no']);
 assert.deepEqual(g.never.map(x=>x.id),['silent']);
 assert.deepEqual(optInCounts(g),{agreed:2,refused:1,never:1,total:4});
});

test('archived, demo and other-branch members are not counted at all',()=>{
 const g=optInGroups(state,'main');
 const ids=g.live.map(x=>x.id);
 assert.ok(!ids.includes('archived')&&!ids.includes('demo')&&!ids.includes('other-branch'));
});

test('the filter shows exactly one state, and "all" shows every live member',()=>{
 const g=optInGroups(state,'main');
 assert.deepEqual(optInShown(g,'agreed').map(x=>x.id),['yes','staff-yes']);
 assert.deepEqual(optInShown(g,'refused').map(x=>x.id),['no']);
 assert.deepEqual(optInShown(g,'never').map(x=>x.id),['silent']);
 assert.deepEqual(optInShown(g,'all').map(x=>x.id),['yes','staff-yes','no','silent']);
});

test('a member whose consent was never written is never counted as agreed',()=>{
 const g=optInGroups({members:[m('blank',{whatsapp:undefined}),m('empty',{whatsapp:{}})]},'main');
 assert.equal(g.agreed.length,0,'an empty consent object is not a yes');
 assert.deepEqual(g.never.map(x=>x.id),['blank','empty']);
});
