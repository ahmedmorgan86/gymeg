// --header-h has to live on the document element, not on the shell: the toast and the assistant
// panel render in a portal on <body>, so a variable set on the shell never reaches them and they
// fall back to a guessed 82/48. This asserts the measured value lands where every portal can see it.
import {test} from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><header id="h"></header><div id="root"></div>',{url:'https://gymos.test',pretendToBeVisual:true});
Object.defineProperty(globalThis,'window',{value:dom.window,configurable:true});
Object.defineProperty(globalThis,'document',{value:dom.window.document,configurable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
globalThis.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
globalThis.MutationObserver=dom.window.MutationObserver;
globalThis.requestAnimationFrame=(cb)=>{cb(0);return 1;};
globalThis.cancelAnimationFrame=()=>{};
const header=document.getElementById('h');
header.getBoundingClientRect=()=>({height:60,width:800,top:0,left:0,right:800,bottom:60,x:0,y:0,toJSON(){return{}}});
const React=await import('react');
const {createRoot}=await import('react-dom/client');
const {useHeaderHeight}=await import('../app/use-header-height.ts');

function Shell(){
  useHeaderHeight();
  return React.createElement('div',null,'shell');
}

test('the console publishes its measured header height on the document element',async()=>{
  document.documentElement.style.removeProperty('--header-h');
  const root=createRoot(document.getElementById('root'));
  await React.act(async()=>root.render(React.createElement(Shell)));
  const value=document.documentElement.style.getPropertyValue('--header-h');
  assert.equal(value,'68px','a 60px header becomes 68: its own height plus the 8px of air the design asks for');
  assert.equal(document.body.style.getPropertyValue('--header-h'),'','the value is not left on the body, where a portal would miss it');
  await React.act(async()=>root.render(React.createElement('div',null)));
});

test('the variable lands when the top bar appears after the hook has run',async()=>{
  document.documentElement.style.removeProperty('--header-h');
  document.getElementById('h')?.remove();
  const host=document.createElement('div');
  document.body.appendChild(host);
  const root=createRoot(host);
  await React.act(async()=>root.render(React.createElement(Shell)));
  assert.equal(document.documentElement.style.getPropertyValue('--header-h'),'','nothing to measure yet: the console is still drawing its loading shell');
  const bar=document.createElement('header');
  bar.className='topbar';
  bar.getBoundingClientRect=()=>({height:60,width:800,top:0,left:0,right:800,bottom:60,x:0,y:0,toJSON(){return{}}});
  await React.act(async()=>{
    document.body.insertBefore(bar,host);
    await new Promise(r=>setTimeout(r,0));
    await new Promise(r=>setTimeout(r,20));
  });
  assert.equal(document.documentElement.style.getPropertyValue('--header-h'),'68px','the header mounted after the effect, and the hook watched for it instead of waiting for a scroll');
  await React.act(async()=>root.render(React.createElement('div',null)));
});
