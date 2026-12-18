import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:1000}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
// 4: sign-in screen facts (before entering)
const signin=await p.evaluate(()=>{
  const menus=[...document.querySelectorAll('details.mobileNav')].filter(e=>e.getBoundingClientRect().height>0).length;
  const h=[...document.querySelectorAll('h1,h2')].filter(e=>e.offsetParent).map(e=>(e.textContent||'').trim()).slice(0,3);
  const portal=[...document.querySelectorAll('a')].find(a=>/بوابة الأعضاء|Member portal/.test((a.textContent||'').trim()));
  return {mobileMenus:menus,heads:h,portalLink:portal?(portal.textContent||'').trim().slice(0,30):null};
});
console.log('SIGNIN', JSON.stringify(signin).slice(0,300));
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(5000);
const nav=async(label)=>{await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));await p.evaluate((l)=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>(x.getAttribute('aria-label')||'').includes(l));if(b)b.click();},label);await p.waitForTimeout(4000);};
// 1 collections
await nav('التحصيل');
const col=await p.evaluate(()=>{
  const txt=document.body.innerText;
  const filters=[...document.querySelectorAll('button,[role=tab],select')].map(e=>(e.textContent||'').trim()).filter(t=>/كل الفواتير|رصيد|balance/i.test(t)).slice(0,4);
  const rows=[...document.querySelectorAll('table tbody tr')].length;
  return {rows,filters,txtSample:txt.replace(/\s+/g,' ').slice(0,160)};
});
console.log('COLLECTIONS', JSON.stringify(col).slice(0,400));
await p.screenshot({path:'/downloads/v4-collections-1280.png'});
// click the first row to see the side panel
const clicked=await p.evaluate(()=>{const r=document.querySelector('table tbody tr');if(r){r.click();return true;}return false;});
await p.waitForTimeout(2500);
const panel=await p.evaluate(()=>{
  const d=[...document.querySelectorAll('dialog,[role=dialog],aside')].filter(e=>e.offsetParent);
  const t=document.body.innerText.replace(/\s+/g,' ');
  return {dialogs:d.length,hasMember:/العضو/.test(t),hasPlan:/الباقة/.test(t),hasDue:/الاستحقاق/.test(t),hasRemaining:/المتبقي|متبقي/.test(t)};
});
console.log('INVOICE_PANEL', JSON.stringify(panel));
await p.screenshot({path:'/downloads/v4-invoice-panel-1280.png'});
await b.close();
