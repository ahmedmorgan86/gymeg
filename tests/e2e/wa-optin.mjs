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
await p.waitForTimeout(2500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForFunction(()=>/TEST CLUB/.test((document.querySelector('.workspace-switch')?.textContent)||''),{timeout:30000}).catch(()=>{});
await p.waitForTimeout(2000);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.locator('button[aria-label="رسائل الأعضاء"]').first().click();
const nt=p.locator('nav.tabs.standalone button').filter({hasText:'الإشعارات'}).first();
console.log('NOTIF_TAB', await nt.count());
if(await nt.count()){await nt.click();await p.waitForTimeout(2500);}
try{await p.waitForFunction(()=>/موافقات الأعضاء/.test(document.body.innerText),{timeout:15000});console.log('OPTIN_PRESENT true');}
catch{console.log('OPTIN_PRESENT false');}
const info=await p.evaluate(()=>{
  const sec=[...document.querySelectorAll('section.card')].find(s=>/موافقات الأعضاء/.test(s.querySelector('h2')?.textContent||''));
  if(!sec)return {found:false};
  const status=(sec.querySelector('[role=status]')?.textContent||'').trim();
  const sel=sec.querySelector('select[aria-label*="تصفية"]');
  const opts=sel?[...sel.options].map(o=>o.textContent.trim()):[];
  const linkBtn=[...sec.parentElement.querySelectorAll('button')].some(x=>/لينك موافقة/.test((x.textContent||'').trim()));
  return {found:true,status,opts,linkBtn,approveAll:/موافق على الكل/.test(document.body.innerText)};
});
console.log('OPTIN', JSON.stringify(info).slice(0,700));
const tabsCount=await p.evaluate(()=>document.querySelectorAll('nav.tabs').length);
console.log('NAV_TABS', tabsCount);
await p.screenshot({path:'/downloads/wa-page-full.png',fullPage:true});
console.log('FULLSHOT ok');
const sec=p.locator('section.card').filter({hasText:'موافقات الأعضاء'}).first();
if(await sec.count()){await sec.scrollIntoViewIfNeeded();await p.waitForTimeout(800);await sec.screenshot({path:'/downloads/wa-optin-1280.png'});console.log('SHOT ok');}
await b.close();
