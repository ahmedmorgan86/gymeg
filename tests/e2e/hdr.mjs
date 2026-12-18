import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h] of [[365,750],[390,844]]){
  const p=await b.newPage({viewport:{width:w,height:h}});
  await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const hd=document.querySelector('header');
    const r=hd.getBoundingClientRect();
    const kids=[...hd.querySelectorAll(':scope > *')].map(e=>({tag:e.tagName,cls:(e.className||'').toString().slice(0,26),t:Math.round(e.getBoundingClientRect().top),h:Math.round(e.getBoundingClientRect().height)}));
    return {h:Math.round(r.height),kids};
  });
  console.log('HDR'+w, JSON.stringify(m).slice(0,400));
  await p.close();
}
await b.close();
