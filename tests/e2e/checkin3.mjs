import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:1280,height:1000}});
const p=await ctx.newPage();
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/إدارة الأعضاء والحضور/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
await p.evaluate(()=>{const r=[...document.querySelectorAll('table tbody tr')].find(x=>/تجربة عضو رسائل/.test(x.innerText));const btn=r&&r.querySelector('button');if(btn)btn.click();});
await p.waitForTimeout(2500);
for(let i=0;i<3;i++){
  const btn=p.getByRole('button',{name:/^تسجيل حضور$/}).first();
  if(!await btn.count()){console.log('NO_BTN', i); break;}
  await btn.click();
  await p.waitForTimeout(2000);
  // confirm dialog if present
  const ok=p.getByRole('button',{name:/تأكيد|تسجيل|موافق/}).last();
  if(await ok.count()){await ok.click().catch(()=>{});await p.waitForTimeout(2000);}
  console.log('CHECKIN', i+1, 'done');
}
const t=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog')].filter(e=>e.offsetParent)[0];return d?d.innerText.replace(/\s+/g,' ').slice(0,200):'';});
console.log('AFTER', JSON.stringify(t).slice(0,260));
await p.screenshot({path:'/downloads/checkin-after.png'});
await b.close();
