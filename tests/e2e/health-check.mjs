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
// member card: commitment bar
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/إدارة الأعضاء والحضور/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4500);
const card=await p.evaluate(()=>{const t=document.body.innerText.replace(/\s+/g,' ');return {commitment:/التزام|commitment|12 أسبوع|12 weeks/i.test(t),slice:t.slice(0,120)};});
console.log('MEMBER', JSON.stringify(card).slice(0,300));
await p.screenshot({path:'/downloads/health-member.png'});
// club hub / health table
await p.goto('https://gymeg.com/clubs',{waitUntil:'networkidle',timeout:45000});
await p.waitForTimeout(2500);
const hub=await p.evaluate(()=>{const t=document.body.innerText.replace(/\s+/g,' ');return {health:/صحة|health/i.test(t),slice:t.slice(0,140)};});
console.log('HUB', JSON.stringify(hub).slice(0,300));
await p.screenshot({path:'/downloads/health-hub.png'});
await b.close();
