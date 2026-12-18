import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [u,w,h] of [['/en',1280,700],['/',1024,768]]) {
  const p=await b.newPage({viewport:{width:w,height:h}});
  await p.goto('http://localhost:3110'+u,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{const B=s=>{const e=document.querySelector(s);if(!e)return null;const q=e.getBoundingClientRect();return {t:Math.round(q.top),b:Math.round(q.bottom),h:Math.round(q.height)}};
    return {hero:B('[class*=heroBand] [class*=hero_]'),copy:B('[class*=heroCopy]'),visual:B('[class*=productVisual]'),h1:B('[class*=heroCopy] h1')};});
  console.log(u,w+'x'+h,JSON.stringify(r));
  await p.close();
}
await b.close();
