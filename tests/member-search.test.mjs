// The member search box's rule, in one place: three letters is the floor, the fields are the name,
// the two phones, the membership number and the cards, and the state word under the field is the
// one the console's badge uses. The dashboard, the console and the card printer all read this, so
// this test is what stops them drifting apart (search-box pass, 25 Dec 2026).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MIN_QUERY,memberHaystack,searchKey,suggestMembers} from '../app/lib/member-search.ts';
import {emptyState} from '../app/lib/domain.ts';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {registerSourceHooks} from './tsx-hooks.mjs';

const TODAY='2026-12-25';

function club(){
  const s=emptyState();
  s.settings.timezone='Africa/Cairo';
  s.members=[
    {id:'m1',name:'أحمد محمود',phone:'01000000001',branch:'main',joined:'2026-01-01',expires:'2026-12-31',archived:false,demo:false,membershipNumber:'M-1001',card:'CARD-77'},
    {id:'m2',name:'منى سعيد',phone:'01100000002',branch:'main',joined:'2026-01-01',expires:'2026-12-28',archived:false,demo:false},
    {id:'m3',name:'كريم فؤاد',phone:'01200000003',branch:'main',joined:'2026-01-01',expires:'2026-12-01',archived:false,demo:false},
  ];
  return s;
}

const ids=(rows)=>rows.map((r)=>r.member.id);

test('two letters is not a search: the list waits for the third',()=>{
  const s=club();
  assert.equal(MIN_QUERY,3);
  assert.deepEqual(suggestMembers(s,s.members,'أح',false,TODAY),[]);
  assert.deepEqual(suggestMembers(s,s.members,'  أح  ',false,TODAY),[],'spaces do not count as letters');
  assert.deepEqual(ids(suggestMembers(s,s.members,'أحم',false,TODAY)),['m1']);
});

test('the query and the fields are compared the same way: hamza, taa marbuta, alef maqsura, digits',()=>{
  const s=club();
  assert.deepEqual(ids(suggestMembers(s,s.members,'احمد',false,TODAY)),['m1'],'a bare alef finds the hamza spelling');
  assert.deepEqual(ids(suggestMembers(s,s.members,'مني',false,TODAY)),['m2'],'alef maqsura and yaa are one letter');
  assert.equal(searchKey('أَحْمَد'),'احمد','diacritics are dropped');
  assert.equal(searchKey('٠١٠٠٠٠٠٠٠٠١'),'01000000001','Arabic-Indic digits are read as Western');
  assert.deepEqual(ids(suggestMembers(s,s.members,'٠١٠٠٠٠',false,TODAY)),['m1'],'a phone typed in Arabic-Indic digits finds the member');
});

test('the box looks at name, both phones, the membership number and every card',()=>{
  const s=club();
  assert.deepEqual(ids(suggestMembers(s,s.members,'0100',false,TODAY)),['m1']);
  assert.deepEqual(ids(suggestMembers(s,s.members,'M-100',false,TODAY)),['m1'],'membership number, any case');
  assert.deepEqual(ids(suggestMembers(s,s.members,'card-7',false,TODAY)),['m1'],'card code');
  const withOldCard=club();
  withOldCard.members[1].cards=[{code:'OLD-99',status:'replaced',issuedAt:null,reason:'',actor:'',history:[]}];
  assert.deepEqual(ids(suggestMembers(withOldCard,withOldCard.members,'old-9',false,TODAY)),['m2'],'a card the member held before still finds them');
  assert.match(memberHaystack(s.members[0]),/m-1001/);
  assert.doesNotMatch(memberHaystack(s.members[0]),/خطة|plan/,'the suggestion box does not match a plan name the person did not type');
});

test('the state word under the field is the one the console badge shows',()=>{
  const s=club();
  const rows=suggestMembers(s,s.members,'0',false,TODAY);
  assert.deepEqual(rows,[],'one letter is below the floor');
  const all=[...suggestMembers(s,s.members,'01000000001',false,TODAY),...suggestMembers(s,s.members,'01100000002',false,TODAY),...suggestMembers(s,s.members,'01200000003',false,TODAY)];
  const byId=Object.fromEntries(all.map((r)=>[r.member.id,r]));
  assert.equal(byId.m1.state,'Active');assert.equal(byId.m1.tone,'active');
  assert.equal(byId.m2.state,'Expiring soon');assert.equal(byId.m2.tone,'warning');
  assert.equal(byId.m3.state,'Expired');assert.equal(byId.m3.tone,'expired');
  const ar=suggestMembers(s,s.members,'01000000001',true,TODAY)[0];
  assert.equal(ar.state,'اشتراك ساري','Arabic keeps the console wording');
});

test('the list is capped, so one common letter cannot print the whole club',()=>{
  const s=emptyState();
  s.settings.timezone='Africa/Cairo';
  s.members=Array.from({length:40},(_,i)=>({id:'m'+i,name:'عضو رقم '+i,phone:'0100000'+(1000+i),branch:'main',joined:'2026-01-01',expires:'2026-12-31',archived:false,demo:false}));
  assert.equal(suggestMembers(s,s.members,'عضو',false,TODAY).length,8);
  assert.equal(suggestMembers(s,s.members,'عضو',false,TODAY,3).length,3);
});

test('the rows show the name, the phone and the state, and nothing when there is nothing to suggest',async()=>{
  const hook=registerSourceHooks();
  const {default:MemberSearchSuggest}=await import('../app/member-search-suggest.tsx');
  hook.deregister();
  const s=club();
  const rows=suggestMembers(s,s.members,'أحم',false,TODAY);
  const html=renderToStaticMarkup(createElement(MemberSearchSuggest,{rows,ar:false,onPick:()=>{}}));
  assert.match(html,/أحمد محمود/);
  assert.match(html,/01000000001/);
  assert.match(html,/Active/);
  assert.match(html,/class="ms-state active"/);
  assert.match(html,/type="button"/,'a row is a button, so a click opens the member');
  assert.equal(renderToStaticMarkup(createElement(MemberSearchSuggest,{rows:[],ar:false,onPick:()=>{}})),'','no rows, no list');
});

// The Arabic cases Ahmed named: «احمد» and «أحمد» are the same person, and the field is the one
// the members console, the dashboard and the card printer all use.
test('the same name typed with or without the hamza finds the same member', async () => {
  const {searchKey, suggestMembers} = await import('../app/lib/member-search.ts');
  assert.equal(searchKey('أحمد'), searchKey('احمد'), 'the two spellings fold to one key');
  const member = (id, name, phone) => ({id, name, phone, branch: 'b1', joined: '2026-01-01', expires: '2027-01-01', consent: true});
  const state = {settings: {timezone: 'Africa/Cairo', currency: 'EGP'}, members: [], visits: [], payments: [], invoices: [], plans: [], branches: [{id: 'b1', name: 'Main'}]};
  const people = [member('m1', 'أحمد محمد', '01097905455'), member('m2', 'سارة علي', '01234567890')];
  const withHamza = suggestMembers(state, people, 'أحمد', true, '2026-12-25');
  const without = suggestMembers(state, people, 'احمد', true, '2026-12-25');
  assert.deepEqual(withHamza.map((r) => r.member.id), ['m1']);
  assert.deepEqual(without.map((r) => r.member.id), ['m1'], '«احمد» finds «أحمد محمد»');
  assert.deepEqual(suggestMembers(state, people, 'اح', true, '2026-12-25'), [], 'two letters suggest nothing');
});

// One rule for every search field: the same three-letter floor, the same Arabic fold, the same
// eight-row ceiling, whatever the records are.
test('the shared matcher folds Arabic and caps the list, whatever the records are', async () => {
  const {matchingRecords, searchKey} = await import('../app/lib/member-search.ts');
  const products = [
    {name: 'واي بروتين ٢ كيلو', code: 'SKU-9001'},
    {name: 'واي بروتين ٥ كيلو', code: 'SKU-9002'},
    {name: 'شيكر', code: 'SKU-7000'},
  ];
  const hay = (p) => searchKey(`${p.name} ${p.code}`);
  assert.equal(matchingRecords(products, 'وا', hay).length, 0, 'two letters suggest nothing');
  assert.deepEqual(matchingRecords(products, 'واي ب', hay).map((p) => p.code), ['SKU-9001', 'SKU-9002']);
  assert.deepEqual(matchingRecords(products, 'sku-7000', hay).map((p) => p.code), ['SKU-7000'], 'the code is searched too');
  const many = Array.from({length: 20}, (_, i) => ({name: `منتج ${i}`, code: `C${i}`}));
  assert.equal(matchingRecords(many, 'منتج', hay).length, 8, 'never more than eight rows');
});
