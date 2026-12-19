import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [w,h] of [[1440,900],[390,844]]) {
  for (const lang of ['ar','en']) {
    const p=await b.newPage({viewport:{width:w,height:h}});
    await p.goto('https://gymeg.com'+(lang==='en'?'/en':'/'),{waitUntil:'networkidle',timeout:60000});
    await p.waitForTimeout(2200);
    const info=await p.evaluate(()=>{
      const isFixed=e=>e&&getComputedStyle(e).position==='fixed';
      const wa=[...document.querySelectorAll('a[href*="wa.me"]')].filter(isFixed).length;
      const btn=document.querySelector('.gymeg-embed__button');
      const cap=document.querySelector('.gymeg-embed__caption');
      const R=e=>{if(!e)return null;const q=e.getBoundingClientRect();return {w:Math.round(q.width),h:Math.round(q.height),x:Math.round(q.left)+'-'+Math.round(q.right),y:Math.round(q.top)+'-'+Math.round(q.bottom)}};
      return {fixedWhatsApp:wa,button:R(btn),caption:cap?getComputedStyle(cap).display:null};
    });
    console.log(`${w}x${h} ${lang}`, JSON.stringify(info));
    await p.screenshot({path:`/downloads/after813-${lang}-${w}x${h}.png`});
    await p.close();
  }
}
await b.close();
