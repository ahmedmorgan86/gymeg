import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const u of ['/','/en']) {
  const p=await b.newPage({viewport:{width:1440,height:900}});
  await p.goto('https://gymeg.com'+u,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(2000);
  const r=await p.evaluate(()=>{const i=document.querySelector('[class*=laptopScreen] img');if(!i)return null;const q=i.getBoundingClientRect();return {nat:i.naturalWidth+'x'+i.naturalHeight,w:Math.round(q.width),h:Math.round(q.height),src:i.currentSrc.slice(-60)}});
  console.log(u,JSON.stringify(r));
  await p.screenshot({path:'/downloads/srv-home-'+(u==='/'?'ar':'en')+'-1440x900.png'});
  await p.close();
}
await b.close();
