import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
for(const [w,h,tag] of [[1280,1000,'1280'],[390,844,'390']]){
const p=await b.newPage({viewport:{width:w,height:h}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
if(w<520){await p.evaluate(()=>{const s=document.querySelector('details.mobileNav summary');if(s)s.click();});await p.waitForTimeout(600);}
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/الاشتراكات والمستحقات/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
// sub-tab: تحصيل المستحقات
await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='تحصيل المستحقات');if(b)b.click();});
await p.waitForTimeout(4000);
const s=await p.evaluate(()=>{
  const t=document.body.innerText.replace(/\s+/g,' ');
  const toggles=[...document.querySelectorAll('button,[role=tab],label')].map(e=>(e.textContent||'').trim()).filter(x=>/كل الفواتير|عليها رصيد|رصيد/.test(x)).slice(0,5);
  const rows=[...document.querySelectorAll('table tbody tr, [role=row]')].length;
  return {rows,toggles,slice:t.slice(0,240)};
});
console.log('DUES'+tag, JSON.stringify(s).slice(0,520));
await p.screenshot({path:`/downloads/v4-dues2-${tag}.png`});
// open the first invoice
const opened=await p.evaluate(()=>{const c=[...document.querySelectorAll('table tbody tr td button, table tbody tr button, [role=row] button')];if(c.length){c[0].click();return c[0].textContent.trim().slice(0,20);}return null;});
await p.waitForTimeout(2500);
const panel=await p.evaluate(()=>{
  const d=[...document.querySelectorAll('dialog,[role=dialog],aside,[class*=sheet],[class*=panel]')].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>200);
  const t=document.body.innerText.replace(/\s+/g,' ');
  return {opened:document.querySelectorAll('dialog[open],[role=dialog]').length,blocks:d.length,member:/العضو/.test(t),plan:/الباقة/.test(t),due:/الاستحقاق/.test(t),remaining:/المتبقي/.test(t)};
});
console.log('PANEL'+tag, JSON.stringify({clicked:opened,...panel}).slice(0,300));
await p.screenshot({path:`/downloads/v4-panel-${tag}.png`});
await p.close();
}
await b.close();
