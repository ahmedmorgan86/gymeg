import {test} from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://gymos.test',pretendToBeVisual:true});
Object.defineProperty(globalThis,'window',{value:dom.window,configurable:true});
Object.defineProperty(globalThis,'document',{value:dom.window.document,configurable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
const React=await import('react');
const {createRoot}=await import('react-dom/client');
const {useDialogFocus}=await import('../app/lib/use-dialog-focus.ts');
const h=React.createElement,root=createRoot(document.getElementById('root'));

function Dialog({onClose}){
  const ref=React.useRef(null);
  useDialogFocus(ref,onClose);
  return h('div',{className:'modal-backdrop'},h('section',{ref,tabIndex:-1,role:'dialog','aria-modal':'true'},
    h('button',{type:'button',className:'first'},'first'),
    h('input',{className:'middle'}),
    h('button',{type:'button',className:'last'},'last')));
}

// Flowbite's MIT modal documents the contract these hand-rolled dialogs have to meet:
// focus enters the dialog, Tab cannot leave it, Escape closes it, focus returns.
test('a dialog takes focus, keeps Tab inside, closes on Escape and gives focus back',async()=>{
  const outside=document.createElement('button');
  outside.textContent='outside';
  document.body.appendChild(outside);
  outside.focus();
  let closed=0;
  await React.act(async()=>root.render(h(Dialog,{onClose:()=>{closed++;}})));
  assert.equal(document.activeElement?.textContent,'first','focus starts on the first control inside the dialog');

  const last=document.querySelector('.last'),first=document.querySelector('.first');
  last.focus();
  await React.act(async()=>{document.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true}));});
  assert.equal(document.activeElement,first,'Tab on the last control wraps to the first');

  first.focus();
  await React.act(async()=>{document.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true}));});
  assert.equal(document.activeElement,last,'Shift+Tab on the first control wraps to the last');

  await React.act(async()=>{document.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  assert.equal(closed,1,'Escape asks the dialog to close');

  await React.act(async()=>root.render(h('div',null)));
  assert.equal(document.activeElement,outside,'focus returns to where it came from');
});
