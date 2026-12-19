import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:1000}});
const js=[];const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message.slice(0,160)));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text().slice(0,160));});
p.on('response',r=>{const u=r.url();if(/\.js(\?|$)/.test(u))js.push(u);});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(2500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForFunction(()=>/TEST CLUB/.test((document.querySelector('.workspace-switch')?.textContent)||''),{timeout:30000}).catch(()=>{});
await p.waitForTimeout(2000);
const before=js.length;
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.locator('button[aria-label="رسائل النادي"]').first().click();
await p.waitForTimeout(5000);
const after=js.slice(before);
console.log('NEW_JS', after.length, JSON.stringify(after.map(u=>u.split('/').pop()).slice(0,8)));
// ask the page which of its scripts contain the panel marker
const found=await p.evaluate(async()=>{
  const urls=[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')).filter(Boolean);
  const hits=[];
  for(const u of urls){try{const t=await (await fetch(u)).text();if(t.includes('أقسام واتساب'))hits.push(u.split('/').pop());}catch{}}
  return {count:urls.length,hits};
});
console.log('MARKER', JSON.stringify(found));
console.log('ERRS', JSON.stringify(errs.slice(0,5)));
await b.close();
