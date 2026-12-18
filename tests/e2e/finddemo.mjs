import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:1512,height:788}});
const p=await ctx.newPage();
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:5});
await p.locator('input[name=password]').first().type(P,{delay:5});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(2500);
const n=await p.getByRole('button',{name:/دخول لوحة النادي/}).count();
for (let i=0;i<n;i++){
  await p.goto('https://gymeg.com/clubs',{waitUntil:'networkidle'});
  await p.waitForTimeout(1200);
  const btns=p.getByRole('button',{name:/دخول لوحة النادي/});
  const club=await p.evaluate(i=>{const c=document.querySelectorAll('[class*=club],li,article');return (document.body.innerText.match(/TEST CLUB[^\n]*/g)||[])[i]||''},i);
  await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),btns.nth(i).click()]);
  await p.waitForTimeout(4000);
  const demo=await p.evaluate(()=>{const t=document.body.innerText;return {banner:/DEMO WORKSPACE|وضع التجربة/.test(t), head:t.replace(/\n+/g,' | ').slice(0,220)}});
  console.log(i,'|',club,'|',demo.banner,'|',demo.head);
}
await b.close();
