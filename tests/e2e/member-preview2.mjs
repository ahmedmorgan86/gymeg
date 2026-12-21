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
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/إدارة الأعضاء والحضور/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
await p.evaluate(()=>{const r=[...document.querySelectorAll('table tbody tr')].find(x=>/تجربة عضو رسائل/.test(x.innerText));const btn=r&&r.querySelector('button');if(btn)btn.click();});
await p.waitForTimeout(2500);
await p.getByRole('button',{name:/تطبيق الموبايل والـ PIN/}).first().click();
await p.waitForTimeout(2000);
const info=await p.evaluate(()=>{const els=[...document.querySelectorAll('a,button')].filter(e=>/معاينة تطبيق العضو/.test(e.textContent||''));return els.map(e=>({tag:e.tagName,href:e.getAttribute('href'),cls:(e.className||'').toString().slice(0,24)}));});
console.log('PREVINFO', JSON.stringify(info).slice(0,300));
const prev=p.getByText(/معاينة تطبيق العضو/).first();
console.log('PREV', await prev.count());
if(await prev.count()){
  const href=await p.evaluate(()=>{const a=[...document.querySelectorAll('a')].find(e=>/معاينة تطبيق العضو/.test(e.textContent||''));return a?a.getAttribute('href'):null;});
  const target=await ctx.newPage();
  await target.goto('https://gymeg.com'+href,{waitUntil:'networkidle',timeout:60000});
  await target.waitForTimeout(4000);
  console.log('URL', target.url().slice(0,70));
  const t=await target.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,220));
  console.log('APP', JSON.stringify(t).slice(0,280));
  const tabs=await target.evaluate(()=>[...document.querySelectorAll('button,[role=tab]')].map(b=>(b.textContent||'').trim()).filter(t=>t&&t.length<24).slice(0,14));
  console.log('TABS', JSON.stringify(tabs));
  for(const label of ['حضوري','التزام','الالتزام','Commitment','Attendance']){
    const b=target.getByRole('button',{name:label,exact:true}).first();
    if(await b.count()){await b.click().catch(()=>{});await target.waitForTimeout(2500);break;}
  }
  const c=await target.evaluate(()=>{const t=document.body.innerText;const i=t.indexOf('التزام');return {found:/التزام|commitment|12 أسبوع/i.test(t),around:i>0?t.replace(/\s+/g,' ').slice(Math.max(0,i-100),i+200):''};});
  console.log('COMMITMENT', JSON.stringify(c).slice(0,400));
  await target.screenshot({path:'/downloads/commitment-map.png',fullPage:true});
  const boxes=await target.evaluate(()=>document.querySelectorAll('[class*=consistency] div, [class*=commit] div').length);
  console.log('BOXES', boxes);
}
await b.close();
