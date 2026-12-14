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

// A menu item closes with its menu, so the element that opened the dialog is already
// gone by the time it closes. Focusing a detached node does nothing and the keyboard
// user lands on <body>; the stable trigger passed as restoreTo is the way back.
test('a dialog whose opener left the page returns focus to the stable trigger, not <body>',async()=>{
  const trigger=document.createElement('button');
  trigger.textContent='account menu';
  document.body.appendChild(trigger);
  const item=document.createElement('button');
  item.textContent='menu item';
  document.body.appendChild(item);
  item.focus();
  const restoreTo={current:trigger};
  function Inner({onClose}){
    const ref=React.useRef(null);
    useDialogFocus(ref,onClose,{restoreTo});
    return h('section',{ref,tabIndex:-1,role:'dialog','aria-modal':'true'},h('button',{type:'button'},'only'));
  }
  await React.act(async()=>root.render(h(Inner,{onClose:()=>{}})));
  assert.equal(document.activeElement?.textContent,'only','focus starts inside the dialog');
  item.remove();
  await React.act(async()=>root.render(h('div',null)));
  assert.equal(document.activeElement,trigger,'focus lands on the control that opened the dialog');
  trigger.remove();
});

// The member app re-renders on its poll, and it passes a fresh arrow for close every
// time: that must not re-run the dialog effect and drag focus back to the first box.
test('a re-render with a new close callback leaves the field someone is typing in alone',async()=>{
  function Inner({onClose}){
    const ref=React.useRef(null);
    useDialogFocus(ref,onClose,{});
    return h('section',{ref,tabIndex:-1,role:'dialog','aria-modal':'true'},h('button',{type:'button'},'first'),h('input',{className:'typing'}));
  }
  await React.act(async()=>root.render(h(Inner,{onClose:()=>{}})));
  const typing=document.querySelector('.typing');
  typing.focus();
  await React.act(async()=>root.render(h(Inner,{onClose:()=>{}})));
  assert.equal(document.activeElement,typing,'focus stays where the person put it');
  await React.act(async()=>root.render(h('div',null)));
});
