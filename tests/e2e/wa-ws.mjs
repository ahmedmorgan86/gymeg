import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:1000}});
const urls=new Set();
p.on('response',r=>{const u=r.url();if(/\.js(\?|$)/.test(u))urls.add(u);});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(2500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForFunction(()=>/TEST CLUB/.test((document.querySelector('.workspace-switch')?.textContent)||''),{timeout:30000}).catch(()=>{});
await p.waitForTimeout(4000);
// find the chunk that holds the workspace page chain and print the whatsapp branch
const found=await p.evaluate(async()=>{
  const urls=[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')).filter(Boolean);
  const out=[];
  for(const u of urls){try{const t=await (await fetch(u)).text();if(t.includes('إدارة الأعضاء والحضور')||t.includes('"whatsapp"===')){const m=t.match(/.{80}"whatsapp"===[^,]{0,80}/);out.push({u:u.split('/').pop(),snippet:m?m[0]:'no-branch'});}}catch{}}
  return out;
});
console.log('WS_CHUNK', JSON.stringify(found).slice(0,700));
await b.close();
