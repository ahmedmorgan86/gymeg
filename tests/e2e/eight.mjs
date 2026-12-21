import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
// 1: assistant bubble vs the whatsapp line on home
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const home=await p.evaluate(()=>{
  const byText=t=>[...document.querySelectorAll('*')].find(e=>e.children.length===0&&(e.textContent||'').trim().startsWith(t));
  const bubble=[...document.querySelectorAll('button,a')].find(e=>/مساعد|assistant/i.test(e.getAttribute('aria-label')||e.textContent||''));
  const wa=byText('واتساب')||byText('WhatsApp');
  const r=e=>e?e.getBoundingClientRect():null;
  const bb=r(bubble),ww=r(wa);
  const overlap=bb&&ww?Math.max(0,Math.min(bb.bottom,ww.bottom)-Math.max(bb.top,ww.top))*Math.max(0,Math.min(bb.right,ww.right)-Math.max(bb.left,ww.left)):0;
  const hd=document.querySelector('header').getBoundingClientRect();
  // 2: anything between header bottom and the hero heading
  const h1=[...document.querySelectorAll('h1')].find(e=>e.offsetParent);
  const heroTop=h1?h1.getBoundingClientRect().top:0;
  const between=[...document.querySelectorAll('header ~ * *')].filter(e=>{const x=e.getBoundingClientRect();return x.height>0&&x.top>=hd.bottom-1&&x.bottom<=heroTop+1&&(e.textContent||'').trim().length>0&&e.children.length===0;}).slice(0,3).map(e=>({t:(e.textContent||'').trim().slice(0,20),top:Math.round(e.getBoundingClientRect().top)}));
  return {headerH:Math.round(hd.height),bubble:bb?{x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)}:null,waLine:ww?{y:Math.round(ww.top),h:Math.round(ww.height)}:null,overlapArea:Math.round(overlap),heroTop:Math.round(heroTop),between};
});
console.log('HOME', JSON.stringify(home).slice(0,500));
await p.screenshot({path:'/downloads/eight-home-390.png',clip:{x:0,y:0,width:390,height:600}});
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const reg=await p.evaluate(()=>{
  const h=document.documentElement.scrollHeight;
  const pw=document.querySelector('input[type=password]');
  const pwVal=pw?pw.value:'';
  const tabs=[...document.querySelectorAll('button,[role=tab]')].filter(e=>/حساب جديد|تسجيل الدخول/.test((e.textContent||'').trim())).map(e=>{const r=e.getBoundingClientRect();return {t:(e.textContent||'').trim().slice(0,14),x:Math.round(r.x)};});
  return {pageH:h,viewport:window.innerHeight,passwordValue:pwVal,passwordLen:pwVal.length,tabs};
});
console.log('REG', JSON.stringify(reg).slice(0,400));
await p.screenshot({path:'/downloads/eight-register-390.png',fullPage:false});
await p.goto('https://gymeg.com/support-login',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1000);
const sup=await p.evaluate(()=>{const hd=document.querySelector('header');const card=document.querySelector('main > *')||document.querySelector('form');return {hasHeader:!!hd,headerH:hd?Math.round(hd.getBoundingClientRect().height):0,cardTop:card?Math.round(card.getBoundingClientRect().top):null};});
console.log('SUPPORT', JSON.stringify(sup));
await b.close();
