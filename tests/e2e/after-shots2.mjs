import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750},deviceScaleFactor:2});
// home: trust line vs launcher, and the menu on top
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(2000);
const home=await p.evaluate(()=>{
  const rr=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),l:Math.round(x.left),r:Math.round(x.right)};};
  const fab=document.querySelector('.gymeg-embed');
  const trust=document.querySelector('[class*=trustLine]');
  const a=fab?rr(fab):null,c=trust?rr(trust):null;
  const inter=a&&c?{w:Math.max(0,Math.min(a.r,c.r)-Math.max(a.l,c.l)),h:Math.max(0,Math.min(a.b,c.b)-Math.max(a.t,c.t))}:null;
  const band=document.querySelector('[class*=heroBand]');
  const header=document.querySelector('header');
  return {fab:a,trust:c,inter,gapAboveBand:band&&header?Math.round(band.getBoundingClientRect().top-header.getBoundingClientRect().bottom):null};
});
console.log('HOME_AFTER', JSON.stringify(home));
await p.screenshot({path:'/downloads/after-home-365.png'});
// menu open: is it above the hero?
const menuClick=await p.evaluate(()=>{const d=document.querySelector('details[class*=mobileNav]');if(d){d.open=true;return true;}return false;});
await p.waitForTimeout(900);
const menu=await p.evaluate(()=>{
  const panel=document.querySelector('[class*=mobileNavPanel]');
  const h1=document.querySelector('h1');
  if(!panel||!h1)return {panel:false};
  const pr=panel.getBoundingClientRect(),hr=h1.getBoundingClientRect();
  const mid=document.elementFromPoint(Math.round(pr.left+20),Math.round(pr.top+30));
  return {open:true,panelTop:Math.round(pr.top),h1Top:Math.round(hr.top),topElementAtPanel:mid?(mid.className||'').toString().slice(0,40):null,inPanel:panel.contains(mid)};
});
console.log('MENU_AFTER', JSON.stringify(menu));
await p.screenshot({path:'/downloads/after-menu-365.png'});
// sign-in
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const reg=await p.evaluate(()=>{
  const inputs=[...document.querySelectorAll('form input')].map(e=>e.getBoundingClientRect());
  const gaps=[];for(let i=1;i<inputs.length;i++)gaps.push(Math.round(inputs[i].top-inputs[i-1].bottom));
  const tabs=[...document.querySelectorAll('nav button')].map(e=>({t:(e.textContent||'').trim(),l:Math.round(e.getBoundingClientRect().left)}));
  const pw=document.querySelector('input[type=password]');
  return {gaps,tabs,pwPlaceholder:pw?pw.getAttribute('placeholder'):null};
});
console.log('REG_AFTER', JSON.stringify(reg));
await p.screenshot({path:'/downloads/after-register-365.png'});
// support-login
await p.goto('https://gymeg.com/support-login',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const sup=await p.evaluate(()=>{
  const h=document.querySelector('header');
  const card=document.querySelector('section[class*=card]');
  const btns=h?[...h.querySelectorAll('button')].map(e=>({t:(e.textContent||'').trim(),l:Math.round(e.getBoundingClientRect().left)})):[];
  return {hasHeader:!!h,cardTop:card?Math.round(card.getBoundingClientRect().top):null,btns};
});
console.log('SUP_AFTER', JSON.stringify(sup));
await p.screenshot({path:'/downloads/after-support-365.png'});
await b.close();
