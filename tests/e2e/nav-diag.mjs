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
const state=async()=>await p.evaluate(()=>({url:location.href,h1:(document.querySelector('h1')?.innerText||'').trim().slice(0,60),current:[...document.querySelectorAll('nav button[aria-current="page"]')].map(b=>(b.textContent||'').trim().slice(0,30))}));
console.log('START', JSON.stringify(await state()));
const labels=['التحصيل','الأعضاء','التقارير'];
for(const L of labels){
  const btn=p.getByRole('button',{name:L,exact:true}).first();
  const visible=await btn.isVisible().catch(()=>false);
  if(!visible){await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));await p.waitForTimeout(400);}
  await btn.click({timeout:8000}).catch(e=>console.log('CLICKFAIL',L,e.message.slice(0,60)));
  await p.waitForTimeout(3000);
  console.log('AFTER', L, JSON.stringify(await state()));
  await p.screenshot({path:`/downloads/nav-${labels.indexOf(L)}.png`});
}
// summary-click variant
const before=await state();
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=false));
await p.waitForTimeout(400);
const sum=await p.evaluate(()=>{const s=document.querySelector('details.nav-group summary');if(s){s.click();return (s.textContent||'').trim().slice(0,30);}return null;});
await p.waitForTimeout(700);
const opened=await p.evaluate(()=>document.querySelector('details.nav-group')?.open);
const btn2=p.getByRole('button',{name:'التقارير',exact:true}).first();
const vis2=await btn2.isVisible().catch(()=>false);
await btn2.click({timeout:8000}).catch(()=>{});
await p.waitForTimeout(3000);
console.log('SUMMARY_VARIANT', JSON.stringify({summary:sum,opened,buttonVisible:vis2,before:before.url,after:(await state()).url,afterH1:(await state()).h1}));
await b.close();
