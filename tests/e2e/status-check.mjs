import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const p2 of ['/status','/platform/errors']){
  const p=await b.newPage({viewport:{width:1280,height:900}});
  const r=await p.goto('https://gymeg.com'+p2,{waitUntil:'networkidle',timeout:45000}).catch(e=>null);
  await p.waitForTimeout(800);
  const t=await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,140));
  console.log('PAGE'+p2, JSON.stringify({status:r?r.status():null,txt:t}));
  await p.close();
}
await b.close();
