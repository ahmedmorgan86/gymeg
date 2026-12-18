import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h,tag] of [[365,750,'365'],[390,844,'390']]){
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
  await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const m=await p.evaluate(()=>{
    const hd=document.querySelector('header').getBoundingClientRect();
    const band=document.querySelector('[class*=heroBand]').getBoundingClientRect();
    const cs=getComputedStyle(document.querySelector('[class*=heroBand]'));
    return {headerH:Math.round(hd.height),bandTop:Math.round(band.top),gap:Math.round(band.top-hd.bottom),radiusTop:cs.borderStartStartRadius};
  });
  console.log('HERO'+tag, JSON.stringify(m));
  await p.screenshot({path:`/downloads/after-hero-${tag}.png`,clip:{x:0,y:0,width:w,height:400}});
  await p.close();
}
await b.close();
