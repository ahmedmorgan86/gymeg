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
await p.waitForTimeout(3500);
await p.evaluate(()=>{const r=[...document.querySelectorAll('table tbody tr')].find(x=>/تجربة عضو رسائل/.test(x.innerText));const btn=r&&r.querySelector('button');if(btn)btn.click();});
await p.waitForTimeout(2500);
await p.getByRole('button',{name:/سجل الحضور/}).first().click();
await p.waitForTimeout(2500);
const before=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog')].filter(e=>e.offsetParent)[0];const t=d?d.innerText:'';const m=t.match(/الدخول:[^·]{0,40}/);return {line:m?m[0]:'NONE',hasDelete:/حذف زيارة/.test(t)};});
console.log('BEFORE', JSON.stringify(before));
const del=p.getByRole('button',{name:/حذف زيارة/}).first();
console.log('DELBTN', await del.count());
if(await del.count()){
  await del.click();
  await p.waitForTimeout(1500);
  const dlg=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=alertdialog],[role=dialog]')].filter(e=>e.offsetParent);const t=d.map(x=>x.innerText.replace(/\s+/g,' ')).join(' | ');return t.slice(0,240);});
  console.log('CONFIRM', JSON.stringify(dlg));
  await p.screenshot({path:'/downloads/delete-visit-confirm.png'});
  const ok=p.getByRole('button',{name:/^حذف$/}).last();
  if(await ok.count()){await ok.click();await p.waitForTimeout(3000);}
  const after=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog')].filter(e=>e.offsetParent)[0];const t=d?d.innerText:'';return {still:/الدخول:/.test(t),line:(t.match(/الدخول:[^·]{0,40}/)||['NONE'])[0]};});
  console.log('AFTER', JSON.stringify(after));
}
await b.close();
