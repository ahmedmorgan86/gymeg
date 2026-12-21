import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h,tag] of [[365,750,'365'],[390,844,'390'],[1280,900,'1280']]){
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
  await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const hd=document.querySelector('header').getBoundingClientRect();
    const kids=[...document.querySelector('header').children].map(e=>{const r=e.getBoundingClientRect();return {cls:(e.className||'').toString().slice(0,18),t:Math.round(r.top),h:Math.round(r.height),w:Math.round(r.width)};});
    return {headerH:Math.round(hd.height),rows:new Set(kids.map(k=>k.t)).size,kids};
  });
  console.log('HDR'+tag, JSON.stringify(m).slice(0,420));
  await p.screenshot({path:`/downloads/hdr48-${tag}.png`,clip:{x:0,y:0,width:w,height:Math.min(260,h)}});
  await p.close();
}
await b.close();
