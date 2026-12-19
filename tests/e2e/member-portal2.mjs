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
await p.getByRole('button',{name:/تطبيق الموبايل والـ PIN/}).first().click();
await p.waitForTimeout(2000);
const resetBtn=p.getByRole('button',{name:/إعادة تعيين|تعيين رقم سري|إصدار/}).first();
console.log('RESET_BTN', await resetBtn.count());
if(await resetBtn.count()){await resetBtn.click();await p.waitForTimeout(3000);}
const pin=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog')].filter(e=>e.offsetParent)[0];if(!d)return null;const vals=[...d.querySelectorAll('input')].map(i=>i.value).filter(Boolean);const six=vals.find(v=>/^\d{6}$/.test(v));if(six)return six;const t=d.innerText;const m=t.match(/\b\d{6}\b/);return m?m[0]:null;});
const dlgText=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog')].filter(e=>e.offsetParent)[0];return d?d.innerText.replace(/\s+/g,' ').slice(0,2000):'NODLG';});
console.log('DLG2', JSON.stringify(dlgText.slice(400,1600)));
console.log('PIN_FOUND', pin?'yes':'no');
if(pin){
  const c2=await b.newContext({viewport:{width:390,height:844}});
  const m=await c2.newPage();
  await m.goto('https://gymeg.com/member',{waitUntil:'networkidle',timeout:60000});
  await m.waitForTimeout(1500);
  await m.getByRole('button',{name:/رقم العضوية والرقم السري|رقم العضوية/}).first().click().catch(()=>{});
  await m.waitForTimeout(1200);
  const inputs=await m.evaluate(()=>[...document.querySelectorAll('input')].map(i=>({n:i.name,ph:i.placeholder})));
  console.log('INPUTS', JSON.stringify(inputs).slice(0,300));
  const mem=m.locator('input[name=membership], input[name=memberId], input[placeholder*=العضوية]').first();
  const pw=m.locator('input[type=password]').first();
  if(await mem.count()){await mem.fill('20261218-0001');}
  if(await pw.count()){await pw.fill(pin);}
  await m.getByRole('button',{name:/دخول|تسجيل الدخول|متابعة/}).first().click().catch(()=>{});
  await m.waitForTimeout(4000);
  const t=await m.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,200));
  console.log('AFTER_LOGIN', JSON.stringify(t).slice(0,260));
  await m.screenshot({path:'/downloads/member-app-390.png'});
  const hasCommit=await m.evaluate(()=>/التزام|12 أسبوع|commitment/i.test(document.body.innerText));
  console.log('COMMITMENT', hasCommit);
  await c2.close();
}
await b.close();
