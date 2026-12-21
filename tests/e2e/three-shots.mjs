import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
// 1 home top
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const home=await p.evaluate(()=>{
  const hd=document.querySelector('header').getBoundingClientRect();
  const h1=[...document.querySelectorAll('h1')].find(e=>e.offsetParent);
  const h1r=h1?h1.getBoundingClientRect():null;
  const els=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.height>0&&cs.visibility!=='hidden'&&r.top>=hd.bottom-1&&(e.textContent||'').trim()&&e.children.length===0;}).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).slice(0,3).map(e=>({t:(e.textContent||'').trim().slice(0,24),y:Math.round(e.getBoundingClientRect().top)}));
  return {headerH:Math.round(hd.height),heroTitleTop:h1r?Math.round(h1r.top):null,heroTitleBottom:h1r?Math.round(h1r.bottom):null,firstAfterHeader:els};
});
console.log('HOME', JSON.stringify(home).slice(0,400));
const shotBottom=home.heroTitleBottom||300;
await p.screenshot({path:'/downloads/ahmed-1-home-top-390.png',clip:{x:0,y:0,width:390,height:Math.min(844,shotBottom+20)}});
// 2 register full page + steps
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const reg=await p.evaluate(()=>({scrollHeight:document.documentElement.scrollHeight,innerHeight:window.innerHeight,scrollable:document.documentElement.scrollHeight>window.innerHeight+1,bodyText:document.body.innerText.replace(/\s+/g,' ').slice(0,120)}));
console.log('REG', JSON.stringify(reg).slice(0,400));
await p.screenshot({path:'/downloads/ahmed-2-register-390-full.png',fullPage:true});
// 3 support-login
await p.goto('https://gymeg.com/support-login',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const sup=await p.evaluate(()=>{
  const hd=document.querySelector('header');
  const form=document.querySelector('form')||document.querySelector('main > *');
  const cards=[...document.querySelectorAll('main *')].filter(e=>{const r=e.getBoundingClientRect();return r.height>80&&r.width>200;});
  const first=cards[0];
  return {headerH:hd?Math.round(hd.getBoundingClientRect().height):0,cardTop:form?Math.round(form.getBoundingClientRect().top):null,firstBlockTop:first?Math.round(first.getBoundingClientRect().top):null,scrollHeight:document.documentElement.scrollHeight};
});
console.log('SUPPORT', JSON.stringify(sup).slice(0,300));
await p.screenshot({path:'/downloads/ahmed-3-support-top-390.png',clip:{x:0,y:0,width:390,height:600}});
await b.close();
