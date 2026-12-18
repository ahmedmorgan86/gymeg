import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const dpr of [1,2,3]) {
  const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:dpr});
  const p=await ctx.newPage();
  await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{const ims=[...document.querySelectorAll('[class*=panelShots] img')];return ims.map(i=>({nat:i.naturalWidth+'x'+i.naturalHeight,box:Math.round(i.getBoundingClientRect().width)+'x'+Math.round(i.getBoundingClientRect().height),src:(i.currentSrc||'').split('&w=')[1]||i.currentSrc.slice(-40)}))});
  console.log('dpr'+dpr, JSON.stringify(r));
  await ctx.close();
}
await b.close();
