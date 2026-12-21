import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForTimeout(5000);
// 2. dues default filter
const navTo=async(re)=>await p.evaluate((src)=>{const rx=new RegExp(src);const el=[...document.querySelectorAll('.sidebar nav button, nav button')].find(e=>rx.test((e.textContent||'').trim()));if(el){el.click();return (el.textContent||'').trim().slice(0,30);}return null;},re.source);
console.log('NAV1', await navTo(/^التحصيل/));
await p.waitForTimeout(4500);
const dues=await p.evaluate(()=>{const f=[...document.querySelectorAll('button[aria-pressed]')].map(b=>({t:(b.textContent||'').trim().slice(0,25),on:b.getAttribute('aria-pressed')}));const hasAll=/كل الفواتير/.test(document.body.innerText);const rows=document.querySelectorAll('table tbody tr').length;return {filters:f.slice(0,3),hasAllButton:hasAll,rows};});
console.log('DUES', JSON.stringify(dues));
// 1. attendance scan by membership number
console.log('NAV2', await navTo(/^الحضور/));
await p.waitForTimeout(4000);
const scan=await p.evaluate(()=>{const i=[...document.querySelectorAll('input')].find(x=>/امسح|كارت|رقم|بحث/.test(x.placeholder||''));return i?{ph:i.placeholder,name:i.name}:null;});
console.log('SCAN_FIELD', JSON.stringify(scan));
if(scan){
  const inp=p.locator('input').filter({hasNot:p.locator('[type=checkbox]')}).nth(0);
  await inp.fill('20261218-0001').catch(async()=>{await p.locator('input').first().fill('20261218-0001');});
  await p.waitForTimeout(2500);
  const out=await p.evaluate(()=>({hasMember:/تجربة عضو رسائل/.test(document.body.innerText),head:document.body.innerText.slice(0,200).replace(/\n+/g,' | ')}));
  console.log('SCAN_RESULT', JSON.stringify(out).slice(0,300));
}
await p.screenshot({path:'/downloads/seven-attendance.png'});
await b.close();
