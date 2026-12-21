import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto('https://gymeg.com/',{waitUntil:'domcontentloaded',timeout:45000});
await p.waitForTimeout(2500);
const info=await p.evaluate(()=>{
  const ctas=[...document.querySelectorAll('a,button')].map(e=>({t:(e.textContent||'').trim().slice(0,28),href:e.getAttribute('href')||'',y:Math.round(e.getBoundingClientRect().top)})).filter(x=>x.t&&x.y<1600);
  const imgs=[...document.querySelectorAll('img')].map(i=>({src:(i.getAttribute('src')||'').slice(0,70),y:Math.round(i.getBoundingClientRect().top),w:Math.round(i.getBoundingClientRect().width)}));const img=document.querySelector('img');
  return {ctas:ctas.slice(0,12), firstImg:{src:(img?.getAttribute('src')||'').slice(0,60),y:img?Math.round(img.getBoundingClientRect().top):null}, menu:[...document.querySelectorAll('button[aria-expanded]')].length};
});
console.log('HOME', JSON.stringify(info).slice(0,900));const imgs=await p.evaluate(()=>[...document.querySelectorAll('img')].map(i=>({src:(i.getAttribute('src')||'').slice(0,60),y:Math.round(i.getBoundingClientRect().top),w:Math.round(i.getBoundingClientRect().width)})).slice(0,8));console.log('IMGS', JSON.stringify(imgs).slice(0,600));
await b.close();
