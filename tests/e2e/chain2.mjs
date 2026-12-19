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
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/سجل النشاط/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
const rows=await p.evaluate(()=>[...document.querySelectorAll('li,article,tr,div')].filter(e=>/نشاط مسجل|موافق/.test((e.textContent||'').trim())&&(e.textContent||'').trim().length<200).slice(0,4).map(e=>(e.textContent||'').replace(/\s+/g,' ').trim().slice(0,120)));
console.log('ROWS', JSON.stringify(rows).slice(0,500));
// consent panel: get the link again (nonce unchanged) and reuse it
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/رسائل النادي/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/لينك موافقة/.test((x.textContent||'').trim()));if(b)b.click();});
await p.waitForTimeout(3500);
const url=await p.evaluate(()=>{const c=document.querySelector('.consent-link-card');if(!c)return null;const bdi=c.querySelector('bdi')||c.querySelector('code');return (bdi?.textContent||'').trim();});
console.log('URL', JSON.stringify((url||'').slice(0,60)));
if(url){const c2=await b.newContext({viewport:{width:390,height:844}});const m=await c2.newPage();await m.goto(url,{waitUntil:'networkidle',timeout:60000});await m.waitForTimeout(1500);console.log('REUSE', JSON.stringify(await m.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,300))));await m.screenshot({path:'/downloads/chain-reuse2.png'});await c2.close();}
await b.close();
