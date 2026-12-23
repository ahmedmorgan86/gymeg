import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const component=new URL('../app/checkin-picker.tsx',import.meta.url).href;
const hook=registerHooks({
 resolve(spec,ctx,next){try{return next(spec,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec)){try{return next(spec+'.ts',ctx);}catch{return next(spec+'.tsx',ctx);}}throw e;}},
 load(url,ctx,next){if(url.endsWith('.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText};return next(url,ctx);},
});
const {default:CheckinPicker}=await import(component);
const {emptyState}=await import('../app/lib/domain.ts');
hook.deregister();

// Attendance opened from a member's own file arrives with the member already chosen. The receptionist then
// needs the membership state and the reason a check-in is refused, before pressing confirm - that is the whole
// point of the brief (Ahmed, 2026-12-17). The picker used to be rendered only when no member was chosen, so
// that path showed nothing at all.
const today='2026-12-23';
const state=emptyState();
state.members=[
 {id:'valid',branch:'main',name:'عضو ساري',expires:'2027-03-01',membershipNumber:'1001'},
 {id:'blocked',branch:'main',name:'عضو ممنوع',expires:'2026-11-30',membershipNumber:'1002'},
];
const member=id=>state.members.find(m=>m.id===id);

function render(props={}){
 return renderToStaticMarkup(createElement(CheckinPicker,{
  state,members:state.members,today,value:'',onChange:()=>{},query:'',onQuery:()=>{},ar:true,label:m=>m.name,...props,
 }));
}

test('a member chosen in their own file shows the state line and the reason, with no search to re-pick them',()=>{
 const html=render({member:member('blocked')});
 assert.match(html,/data-eligible="no"/,'the refused member is marked ineligible');
 assert.match(html,/حالة العضوية/,'the membership state line is there');
 assert.match(html,/الاشتراك منتهٍ أو لم يبدأ بعد/,'the reason is the sentence the receptionist reads');
 assert.doesNotMatch(html,/ابحث عن العضو/,'no search box when the member is already chosen');
 assert.doesNotMatch(html,/<select/,'no member select when the member is already chosen');
});

test('a valid member chosen in their own file reads as active with no reason',()=>{
 const html=render({member:member('valid')});
 assert.match(html,/data-eligible="yes"/);
 assert.match(html,/ساري/);
 assert.doesNotMatch(html,/الاشتراك منتهٍ/,'an active member carries no refusal sentence');
 assert.doesNotMatch(html,/<select/);
});

test('the free path still searches and picks a member',()=>{
 const html=render({});
 assert.match(html,/ابحث عن العضو/);
 assert.match(html,/<select[^>]*name="member"/);
 assert.doesNotMatch(html,/data-eligible/,'nothing is claimed before a member is chosen');
});

test('a picked member on the free path still shows the state line',()=>{
 const html=render({value:'blocked'});
 assert.match(html,/data-eligible="no"/);
 assert.match(html,/الاشتراك منتهٍ أو لم يبدأ بعد/);
});

test('the attendance dialog no longer hides the picker when the member is known, and the button follows eligibility',()=>{
 const source=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(source,/modal\.type==="checkin"&&!modal\.member&&checkinPicker/,'the member-known case must render the state line');
 assert.match(source,/modal\.type==="checkin"&&\(modal\.member\?checkinPreset:checkinPicker\)/);
 assert.match(source,/modal\.member\?\?members\.find\(m=>m\.id===checkinMember\)/,'eligibility is computed for the member the dialog will save');
 assert.match(source,/modal\.type==="checkin"&&!checkinOk/,'confirm is gated by eligibility on both paths');
 assert.doesNotMatch(source,/modal\.type==="checkin"&&!modal\.member&&!checkinOk/,'the known-member path must not skip the gate');
});
