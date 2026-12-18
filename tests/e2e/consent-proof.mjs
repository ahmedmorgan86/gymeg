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
await p.waitForTimeout(2500);
// the club list: pick TEST CLUB 6
const clubs=await p.evaluate(()=>document.body.innerText.slice(0,400));
console.log('CLUBS_PAGE', JSON.stringify(clubs.slice(0,200)));
const six=p.getByText(/TEST CLUB 6/i).first();
console.log('SIX', await six.count());
if(await six.count()){await six.click();await p.waitForTimeout(4000);}
console.log('URL', p.url());
const ws=await p.evaluate(()=>(document.querySelector('.workspace-switch')?.textContent||'').trim().slice(0,60));
console.log('WS', JSON.stringify(ws));
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.locator('button[aria-label="رسائل النادي"]').first().click();
await p.waitForTimeout(4000);
const panel=await p.evaluate(()=>({tabs:[...document.querySelectorAll('.tabs button')].map(b=>b.textContent.trim()),optinVisible:/موافقات الأعضاء/.test(document.body.innerText),heads:[...document.querySelectorAll('h2')].map(h=>h.textContent.trim()).slice(0,6)}));
console.log('PANEL', JSON.stringify(panel).slice(0,400));
await p.screenshot({path:'/downloads/consent-panel-club6.png'});
await b.close();
