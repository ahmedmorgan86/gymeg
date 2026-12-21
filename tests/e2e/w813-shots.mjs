import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [w,h] of [[1440,900],[390,844]]) {
  for (const lang of ['ar','en']) {
    const p=await b.newPage({viewport:{width:w,height:h}});
    await p.goto('http://localhost:3123'+(lang==='en'?'/en':'/'),{waitUntil:'networkidle',timeout:90000});
    await p.waitForTimeout(2500);
    const info=await p.evaluate(()=>{
      const wa=document.querySelector('a[href*="wa.me"]');
      const waFixed=wa?getComputedStyle(wa).position:'none';
      const embed=document.querySelector('.gymeg-embed');
      const btn=embed?embed.querySelector('.gymeg-embed__button'):null;
      const cap=embed?embed.querySelector('.gymeg-embed__caption'):null;
      const R=e=>{if(!e)return null;const q=e.getBoundingClientRect();return {w:Math.round(q.width),h:Math.round(q.height),x:Math.round(q.left)+'-'+Math.round(q.right),y:Math.round(q.top)+'-'+Math.round(q.bottom)}};
      return {waHref:wa?wa.getAttribute('href').slice(0,30):null,waPosition:waFixed,button:R(btn),caption:cap?{display:getComputedStyle(cap).display,...R(cap)}:null};
    });
    console.log(`${w}x${h} ${lang}`, JSON.stringify(info));
    await p.screenshot({path:`/downloads/w813-${lang}-${w}x${h}.png`});
    await p.close();
  }
}
await b.close();
