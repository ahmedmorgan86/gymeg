import {test} from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://gymos.test',pretendToBeVisual:true});
Object.defineProperty(globalThis,'window',{value:dom.window,configurable:true});
Object.defineProperty(globalThis,'document',{value:dom.window.document,configurable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
const React=await import('react');
const {createRoot}=await import('react-dom/client');
const {act}=React;
const {default:ConfirmButton}=await import('../components/ui/confirm-button.tsx');
const h=React.createElement;

// Ahmed's rule (23 December 2026): no single click writes anything. Every button in groups (a), (b)
// and (c) asks once, and cancelling must leave the data untouched. These are the two cases he asked
// to see for each of the twenty-three buttons; the component is the thing all of them share.

function mount(props){
  const root=createRoot(document.getElementById('root'));
  act(()=>{root.render(h(ConfirmButton,props,'حذف'))});
  return root;
}
const trigger=()=>document.querySelector('#root button');
const action=()=>document.querySelector('[data-slot="alert-dialog-action"]');
const cancel=()=>document.querySelector('[data-slot="alert-dialog-cancel"]');

test('cancelling writes nothing',async()=>{
  let calls=0;
  mount({question:'إلغاء دعوة سلمى؟',onConfirm:()=>{calls++}});
  await act(async()=>{trigger().click()});
  assert.ok(action(),'the question is on screen before anything happens');
  assert.equal(calls,0,'nothing is written when the question opens');
  await act(async()=>{cancel().click()});
  assert.equal(calls,0,'cancelling leaves the data untouched');
});

test('confirming writes once',async()=>{
  let calls=0;
  mount({question:'إلغاء دعوة سلمى؟',onConfirm:()=>{calls++}});
  await act(async()=>{trigger().click()});
  await act(async()=>{action().click()});
  assert.equal(calls,1,'the write happens after the answer, and once');
});

test('the question names the person and the outcome, and says when it cannot be undone',async()=>{
  mount({question:'إلغاء فاتورة البيع لسلمى عادل؟',detail:'الكمية هترجع للمخزون.',irreversible:true,onConfirm:()=>{}});
  await act(async()=>{trigger().click()});
  const text=document.body.textContent;
  assert.match(text,/إلغاء فاتورة البيع لسلمى عادل؟/,'the question names the document and the person');
  assert.match(text,/الكمية هترجع للمخزون/,'the consequence is written out');
  assert.match(text,/لا يمكن التراجع/,'an irreversible action says so');
});
