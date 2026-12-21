import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750},deviceScaleFactor:2});
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(2000);
const btns=await p.evaluate(()=>[...document.querySelectorAll('header button')].map(e=>({aria:e.getAttribute('aria-label'),txt:(e.textContent||'').trim().slice(0,10),exp:e.getAttribute('aria-expanded'),cls:(e.className||'').toString().slice(0,40)})));
console.log('HDR_BTNS', JSON.stringify(btns).slice(0,500));
const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('header button')].find(e=>/قائمة|menu/i.test((e.getAttribute('aria-label')||'')+(e.className||'')));if(el){el.click();return el.getAttribute('aria-label')||'clicked';}return 'NONE';});
await p.waitForTimeout(1200);
const after=await p.evaluate(()=>{
  const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),w:Math.round(x.width),h:Math.round(x.height)};};
  const panels=[...document.querySelectorAll('header nav, header ul, header div')].map(e=>({e,r:r(e),s:getComputedStyle(e)})).filter(x=>x.r.h>150&&x.r.w>150).map(x=>({tag:x.e.tagName,cls:(x.e.className||'').toString().slice(0,40),r:x.r,z:x.s.zIndex,pos:x.s.position,ov:x.s.overflow}));
  const h1=document.querySelector('h1');
  const chain=[];let el=document.querySelector('.public-site_mobileNavPanel___ygw1')||document.querySelector('[class*=mobileNavPanel]');
  while(el&&el!==document.documentElement){const st=getComputedStyle(el);chain.push({tag:el.tagName,cls:(el.className||'').toString().slice(0,34),z:st.zIndex,pos:st.position,ov:st.overflow,tr:st.transform.slice(0,18),iso:st.isolation});el=el.parentElement;}
  const hero=document.querySelector('[class*=heroBand]');
  return {panels:panels.slice(0,3),chain,heroTop:h1?Math.round(h1.getBoundingClientRect().top):null,heroBand:hero?{z:getComputedStyle(hero).zIndex,pos:getComputedStyle(hero).position,ov:getComputedStyle(hero).overflow}:null,docH:document.documentElement.scrollHeight};
});
console.log('CLICKED', t);
console.log('AFTER', JSON.stringify(after).slice(0,700));
await p.screenshot({path:'/downloads/audit-menu-open-365.png'});
await b.close();
