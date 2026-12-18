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
await p.waitForTimeout(3000);
// every JS resource the page has loaded
const res=await p.evaluate(async()=>{
  const urls=[...new Set(performance.getEntriesByType('resource').map(e=>e.name).filter(u=>/\.js(\?|$)/.test(u)))];
  const hits=[];
  for(const u of urls){
    try{const t=await (await fetch(u)).text();
      const m=t.match(/.\{0,120\}whatsapp===.\{0,120\}/);
      if(m)hits.push({u:u.split('/').pop(),snippet:m[0].slice(0,240)});
    }catch{}
  }
  return {count:urls.length,hits:hits.slice(0,3)};
});
console.log('BRANCH', JSON.stringify(res).slice(0,900));
await b.close();
