import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750},deviceScaleFactor:2});
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(2000);
const typo=await p.evaluate(()=>{
  const ps=[...document.querySelectorAll('main p')].filter(e=>(e.textContent||'').trim().length>60);
  const info=ps.slice(0,6).map(e=>{const s=getComputedStyle(e);const r=e.getBoundingClientRect();return {len:(e.textContent||'').trim().length,fs:s.fontSize,lh:s.lineHeight,w:Math.round(r.width),lines:Math.round(r.height/parseFloat(s.lineHeight||'1'))};});
  const longest=info.sort((a,b)=>b.len-a.len)[0];
  const body=getComputedStyle(document.querySelector('main p')||document.body);
  return {bodyFs:body.fontSize,bodyLh:body.lineHeight,paras:info,longest};
});
console.log('TYPO', JSON.stringify(typo).slice(0,700));
const before=await p.evaluate(()=>document.documentElement.scrollHeight);
const menu=await p.evaluate(async()=>{
  const btn=[...document.querySelectorAll('button')].find(e=>e.hasAttribute('aria-expanded')&&e.getBoundingClientRect().width>20);
  const info={found:!!btn,expanded:btn?btn.getAttribute('aria-expanded'):null};
  if(btn){btn.click();}
  return info;
});
await p.waitForTimeout(1200);
const after=await p.evaluate(()=>{
  const btn=[...document.querySelectorAll('button')].find(e=>e.hasAttribute('aria-expanded')&&e.getBoundingClientRect().width>20);
  const cands=[...document.querySelectorAll('nav,ul,div')].filter(e=>{const r=e.getBoundingClientRect();return r.height>100&&r.width>150&&r.top<600;}).map(e=>({e,r:e.getBoundingClientRect()}));
  const panel=cands.length?cands.sort((a,b)=>b.r.height-a.r.height)[0].e:null;
  const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),w:Math.round(x.width),h:Math.round(x.height)};};
  const s=panel?getComputedStyle(panel):null;
  const hero=document.querySelector('h1');
  const heroTop=hero?Math.round(hero.getBoundingClientRect().top+window.scrollY):null;
  return {expanded:btn?btn.getAttribute('aria-expanded'):null,panel:panel?{cls:(panel.className||'').toString().slice(0,50),r:r(panel),z:s.zIndex,pos:s.position,ov:s.overflow}:null,docH:document.documentElement.scrollHeight,heroTop,scrollY:window.scrollY};
});
console.log('MENU', JSON.stringify({...menu,...after,docBefore:before}).slice(0,700));
await p.screenshot({path:'/downloads/audit3-menu-365.png'});
await b.close();
