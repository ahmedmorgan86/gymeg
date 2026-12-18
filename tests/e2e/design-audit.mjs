import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});

// 1 + 2: home
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(2000);
const home=await p.evaluate(()=>{
  const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),r:Math.round(x.right),w:Math.round(x.width),h:Math.round(x.height)};};
  const inter=(a,c)=>({w:Math.max(0,Math.min(a.r,c.r)-Math.max(a.l,c.l)),h:Math.max(0,Math.min(a.b,c.b)-Math.max(a.t,c.t))});
  // the assistant launcher: a fixed button bottom-right with a sparkle icon
  const btns=[...document.querySelectorAll('button,a')].map(e=>({e,r:r(e),t:(e.textContent||'').trim().slice(0,20),aria:e.getAttribute('aria-label')||''}));
  const fab=btns.filter(x=>{const s=getComputedStyle(x.e);return (s.position==='fixed')&&x.r.w>40&&x.r.w<90&&x.r.l>250;}).sort((a,b)=>b.r.b-a.r.b)[0];
  const trust=[...document.querySelectorAll('p,small,div')].find(e=>/كلّم صاحب المنصة على واتساب/.test(e.textContent||'')&&e.children.length<4);
  const tr=trust?r(trust):null;
  const header=document.querySelector('header');
  const hr=header?r(header):null;
  const h1=document.querySelector('h1');
  const h1r=h1?r(h1):null;
  // anything poking under the header above the h1
  const poking=[...document.querySelectorAll('section,div,article')].map(e=>({e,r:r(e)})).filter(x=>hr&&x.r.t<hr.b&&x.r.b>hr.b&&x.r.b<h1r.t+40&&x.r.h<160&&x.r.w>60).slice(0,3).map(x=>({tag:x.e.tagName,cls:(x.e.className||'').toString().slice(0,40),r:x.r,z:getComputedStyle(x.e).zIndex,pos:getComputedStyle(x.e).position}));
  return {fab:fab?fab.r:null,fabAria:fab?fab.aria:null,trust:tr,inter:fab&&tr?inter(fab.r,tr):null,header:hr,h1:h1r,poking};
});
console.log('HOME', JSON.stringify(home).slice(0,900));
await p.screenshot({path:'/downloads/audit-home-390.png'});

// 3 + 4 + 5: register
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const reg=await p.evaluate(()=>{
  const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),w:Math.round(x.width),h:Math.round(x.height)};};
  const form=document.querySelector('form');
  const inputs=[...document.querySelectorAll('input')].map(e=>({type:e.type,name:e.name,ph:e.getAttribute('placeholder'),r:r(e)}));
  const gaps=[];for(let i=1;i<inputs.length;i++)gaps.push(inputs[i].r.t-inputs[i-1].r.b);
  const tabs=[...document.querySelectorAll('button,[role=tab]')].filter(e=>/لدي حساب|حساب جديد|الدخول بالموبايل/.test((e.textContent||'').trim())).map(e=>({t:(e.textContent||'').trim(),l:r(e).l,w:r(e).w}));
  const pw=document.querySelector('input[type=password]');
  return {form:form?r(form):null,vh:window.innerHeight,docH:document.documentElement.scrollHeight,inputs,gaps,tabs,pwPlaceholder:pw?pw.getAttribute('placeholder'):null,pwValue:pw?pw.value.length:null};
});
console.log('REG', JSON.stringify(reg).slice(0,900));
await p.screenshot({path:'/downloads/audit-register-390.png'});

// 6: support-login
await p.goto('https://gymeg.com/support-login',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const sup=await p.evaluate(()=>{
  const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),r:Math.round(x.right),w:Math.round(x.width),h:Math.round(x.height)};};
  const header=document.querySelector('header');
  const card=document.querySelector('form')?.closest('section,div,main')||document.querySelector('main');
  const btns=[...document.querySelectorAll('button,a')].map(e=>({t:(e.textContent||'').trim().slice(0,12),r:r(e)})).filter(x=>/English|نهاري|ليلي/.test(x.t));
  return {header:header?r(header):null,card:card?r(card):null,cardTopGap:card?Math.round(card.getBoundingClientRect().top):null,btns,vh:window.innerHeight};
});
console.log('SUP', JSON.stringify(sup).slice(0,600));
await p.screenshot({path:'/downloads/audit-support-390.png'});
await b.close();
