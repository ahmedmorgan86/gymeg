import {test} from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://gymos.test',pretendToBeVisual:true});
Object.defineProperty(globalThis,'window',{value:dom.window,configurable:true});Object.defineProperty(globalThis,'document',{value:dom.window.document,configurable:true});Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
globalThis.localStorage=dom.window.localStorage;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{default:NotificationCenter}=await import('../app/notification-center.tsx');
const h=React.createElement,root=createRoot(document.getElementById('root'));
const props={scope:'s',branch:'north',ar:true,proposals:[],errors:[],onOpenPulse(){},onOpenCommunity(){}};
test('notification center has no manual enable, disable or test buttons (the owner asked for the test button to go, Dec 9)',async()=>{
 await React.act(async()=>root.render(h(NotificationCenter,props)));
 // 20 December: the bell moved into the avatar menu, so this component is opened by the bar
 // through a window event rather than by a button it draws itself. Only the way in changed -
 // every assertion below is the same one that guards the owner's 9 December rule.
 await React.act(async()=>window.dispatchEvent(new dom.window.Event('gymos:notifications-open')));
 const text=document.body.textContent;
 assert.doesNotMatch(text,/تفعيل تنبيهات|إيقاف التنبيهات/);
 assert.ok([...document.querySelectorAll('button')].some(b=>b.textContent==='قراءة الكل'));
 assert.ok(![...document.querySelectorAll('button')].some(b=>b.textContent==='إشعار تجريبي'));
 const panel=document.querySelector('.notification-panel');
 assert.ok(panel,'the panel is open');
 await React.act(async()=>panel.dispatchEvent(new dom.window.MouseEvent('pointerdown',{bubbles:true})));
 assert.ok(document.querySelector('.notification-panel'),'a tap inside the panel keeps it open');
 await React.act(async()=>document.body.dispatchEvent(new dom.window.MouseEvent('pointerdown',{bubbles:true})));
 assert.equal(document.querySelector('.notification-panel'),null,'a tap outside the panel closes it');
});
