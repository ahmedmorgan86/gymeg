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
// activity feed first
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/سجل النشاط/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4500);
const feed=await p.evaluate(()=>{
  const t=document.body.innerText.replace(/\s+/g,' ');
  const idx=t.indexOf('موافق');
  return {hasConsent:/موافقة|وافق|consent/i.test(t),around:idx>0?t.slice(Math.max(0,idx-160),idx+160):t.slice(0,200)};
});
console.log('FEED', JSON.stringify(feed).slice(0,600));
await p.screenshot({path:'/downloads/chain-activity.png'});
// reuse the token
const url=process.argv[2]||'';
if(url){const c2=await b.newContext({viewport:{width:390,height:844}});const m=await c2.newPage();await m.goto(url,{waitUntil:'networkidle',timeout:60000});await m.waitForTimeout(1200);console.log('REUSE_FULL', JSON.stringify(await m.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,400))));await m.screenshot({path:'/downloads/chain-reuse.png'});await c2.close();}
await b.close();
