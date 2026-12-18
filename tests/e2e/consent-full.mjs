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
await p.waitForTimeout(5000);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/رسائل النادي/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(5000);
const before=await p.evaluate(()=>{const s=[...document.querySelectorAll('[role=status]')].map(e=>(e.textContent||'').trim()).find(t=>/عضو:/.test(t));return s||'NONE';});
console.log('COUNTS_BEFORE', JSON.stringify(before).slice(0,220));
// take the first member's consent link
const clicked=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/لينك موافقة/.test((x.textContent||'').trim()));if(b){b.click();return (b.textContent||'').trim();}return 'NONE';});
console.log('LINK_BTN', JSON.stringify(clicked));
await p.waitForTimeout(3500);
const msg=await p.evaluate(()=>{const s=[...document.querySelectorAll('[role=status],.operation-notice')].map(e=>(e.textContent||'').trim()).filter(Boolean);return s.slice(0,3);});
console.log('MSG', JSON.stringify(msg).slice(0,300));
const url=await p.evaluate(()=>{const c=document.querySelector('.consent-link-card');const bdi=c?c.querySelector('bdi'):null;return bdi?bdi.textContent.trim():'NONE';});
const name=await p.evaluate(()=>{const card=document.querySelector('.consent-link-card');const h=card?card.closest('div')?.querySelector('span')?.textContent:null;return (h||'').trim().slice(0,40);});
console.log('LINK', JSON.stringify(url).slice(0,140));
await p.screenshot({path:'/downloads/consent-link-card.png'});
if(url.startsWith('http')){
  const ctx2=await b.newContext({viewport:{width:390,height:844}});
  const m=await ctx2.newPage();
  await m.goto(url,{waitUntil:'networkidle',timeout:60000});
  await m.waitForTimeout(1200);
  const pageText=await m.evaluate(()=>document.body.innerText.slice(0,200));
  console.log('CONSENT_PAGE', JSON.stringify(pageText).slice(0,220));
  const yes=m.getByRole('button',{name:/أوافق|موافق|Yes/}).first();
  console.log('YES_BTN', await yes.count());
  if(await yes.count()){await yes.click();await m.waitForTimeout(2500);const after=await m.evaluate(()=>document.body.innerText.slice(0,200));console.log('AFTER_TAP', JSON.stringify(after).slice(0,200));await m.screenshot({path:'/downloads/consent-member-page.png'});}
  // reuse the same link: it must be refused
  const m2=await ctx2.newPage();
  await m2.goto(url,{waitUntil:'networkidle',timeout:60000});
  await m2.waitForTimeout(1000);
  const reuse=await m2.evaluate(()=>document.body.innerText.slice(0,160));
  console.log('REUSE', JSON.stringify(reuse).slice(0,180));
  await ctx2.close();
}
await p.reload({waitUntil:'networkidle'});
await p.waitForTimeout(4000);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/رسائل النادي/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
const after2=await p.evaluate(()=>{const s=[...document.querySelectorAll('[role=status]')].map(e=>(e.textContent||'').trim()).find(t=>/عضو:/.test(t));return s||'NONE';});
console.log('COUNTS_AFTER', JSON.stringify(after2).slice(0,220));
await p.screenshot({path:'/downloads/consent-after-1280.png'});
await b.close();
