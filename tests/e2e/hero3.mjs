import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [u,w,h] of [['/en',1280,700],['/',1280,700],['/en',1440,900],['/',1440,900]]) {
  const p=await b.newPage({viewport:{width:w,height:h}});
  await p.goto('https://gymeg.com'+u,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1800);
  const r=await p.evaluate(()=>{const box=s=>{const e=document.querySelector(s);if(!e)return null;const q=e.getBoundingClientRect();return {t:Math.round(q.top),b:Math.round(q.bottom),l:Math.round(q.left),r:Math.round(q.right),w:Math.round(q.width),h:Math.round(q.height)}};
    const signIn=[...document.querySelectorAll('p,a,span')].find(e=>/Already have an account|عندك حساب/.test(e.textContent||''));
    const si=signIn?signIn.getBoundingClientRect():null;
    return {phone:box('[class*=heroPhone]'),tag:box('[class*=visualTag]'),laptop:box('[class*=laptopScreen]'),signIn:si?{t:Math.round(si.top),b:Math.round(si.bottom)}:null,wa:box('a[href*="wa.me"], [class*=whatsapp]')}});
  console.log(u,w+'x'+h,JSON.stringify(r));
  await p.close();
}
await b.close();
