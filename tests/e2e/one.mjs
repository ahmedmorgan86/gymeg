import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [u,w,h] of [['/en',1280,700],['/',1024,768]]) {
  const p=await b.newPage({viewport:{width:w,height:h}});
  await p.goto('http://localhost:3107'+u,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{const els=[...document.querySelectorAll('a,small,p')].filter(e=>/Already have an account|عندك حساب|ابدأ تجربة|Start the 30/.test(e.textContent||''));return els.map(e=>{const q=e.getBoundingClientRect();return {t:Math.round(q.top),b:Math.round(q.bottom),l:Math.round(q.left),r:Math.round(q.right),txt:(e.textContent||'').slice(0,20)}})});
  console.log(u,w+'x'+h,JSON.stringify(r));
  await p.close();
}
await b.close();
