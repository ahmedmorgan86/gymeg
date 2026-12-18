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
await p.waitForTimeout(4500);
const dues=await p.evaluate(()=>{
  const t=document.body.innerText.replace(/\s+/g,' ');
  const tabs=[...document.querySelectorAll('button,[role=tab]')].map(e=>(e.textContent||'').trim()).filter(x=>x&&x.length<30).slice(0,14);
  const rows=[...document.querySelectorAll('table tbody tr')].length;
  return {rows,tabs,tail:t.slice(0,200)};
});
console.log('DUES'+tag, JSON.stringify(dues).slice(0,500));
await p.screenshot({path:`/downloads/v4-dues-${tag}.png`});
await p.close();
}
await b.close();
