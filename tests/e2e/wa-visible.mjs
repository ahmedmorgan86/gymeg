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
await p.locator('button[aria-label="رسائل النادي"]').first().click();
await p.waitForTimeout(4000);
const vis=await p.evaluate(()=>{
  const shown=e=>{const s=getComputedStyle(e);const r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0;};
  const heads=[...document.querySelectorAll('h1,h2,h3')].filter(shown).map(h=>(h.textContent||'').trim()).slice(0,12);
  // the content column: the element that holds the page body
  const main=document.querySelector('main')||document.body;
  const cols=[...main.children].map(e=>({tag:e.tagName,cls:(e.className||'').toString().slice(0,30),shown:shown(e),h:Math.round(e.getBoundingClientRect().height)}));
  return {heads,cols:cols.slice(0,8),tabsNav:document.querySelectorAll('[aria-label="أقسام واتساب"]').length,tabsButtons:[...document.querySelectorAll('.tabs button')].map(b=>b.textContent.trim()).slice(0,8),optin:/موافقات الأعضاء/.test(document.body.innerText),bodyTextLen:document.body.innerText.length};
});
console.log('VIS', JSON.stringify(vis).slice(0,900));
await p.screenshot({path:'/downloads/wa-visible-1280.png'});
await b.close();
