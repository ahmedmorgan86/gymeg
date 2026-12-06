import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const component=new URL('../app/segments-panel.tsx',import.meta.url).href;
const hook=registerHooks({resolve(spec,ctx,next){try{return next(spec,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec))return next(spec+'.ts',ctx);throw e;}},load(url,ctx,next){if(url===component)return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}}).outputText};return next(url,ctx);}});
const {default:SegmentsPanel}=await import(component);
hook.deregister();
const {emptyState}=await import('../app/lib/domain.ts');

function render(ar){
 const s=emptyState();
 s.members=[
  {id:'a',name:'Has Number',phone:'01097905455',gender:'male',branch:'main',joined:'2026-01-01',expires:'2026-12-30',archived:false,demo:false},
  {id:'b',name:'No Number',phone:'',gender:'female',branch:'main',joined:'2026-01-01',expires:'2026-12-30',archived:false,demo:false},
 ];
 return renderToStaticMarkup(createElement(SegmentsPanel,{state:s,branch:'main',ar,owner:'owner-1'}));
}

test('the segment table says WhatsApp is available for a member with a number and not for one without',()=>{
 const html=render(true);
 assert.match(html,/متاح/);
 assert.match(html,/مش متاح/);
 const cells=[...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(m=>m[1]);
 const rowOf=name=>cells.slice(cells.indexOf(name),cells.indexOf(name)+3);
 assert.deepEqual(rowOf('Has Number'),['Has Number','01097905455','متاح']);
 assert.deepEqual(rowOf('No Number'),['No Number','—','مش متاح']);
});

test('the same column reads clearly in English',()=>{
 const html=render(false);
 assert.match(html,/Available/);
 assert.match(html,/Not available/);
});

test('the segment send is offered as its own button and stays disabled until there is text',()=>{
 const html=render(true);
 assert.match(html,/ابعت للشريحة كلها/);
 assert.match(html,/افتح واتساب للعضو الحالي/);
 assert.match(html,/نسخ أرقام الشريحة/);
 const sendButton=html.match(/<button[^>]*>ابعت للشريحة كلها<\/button>/)?.[0]??'';
 assert.match(sendButton,/disabled/,'no text typed yet, so nothing can be sent');
});
