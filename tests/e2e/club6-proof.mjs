import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const NAME='TEST CLUB 6 — first-package proof';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3500);
const before=await p.evaluate(()=>[...document.querySelectorAll('.commercial-card h2')].map(h=>(h.textContent||'').trim()));
console.log('CLUBS_BEFORE', before.length, JSON.stringify(before));
if(!before.some(t=>t.includes('first-package proof'))){
  await p.getByRole('button',{name:/إنشاء نادي/}).first().click();
  await p.waitForTimeout(1500);
  const input=p.locator('input').filter({hasNot:p.locator('[type=checkbox]')}).last();
  await p.locator('label:has-text("اسم النادي") input').first().fill(NAME).catch(async()=>{await input.fill(NAME);});
  await p.waitForTimeout(400);
  await p.getByRole('button',{name:/إنشاء النادي والدخول/}).first().click();
  await p.waitForTimeout(9000);
}
console.log('URL_AFTER_CREATE', p.url());
await p.screenshot({path:'/downloads/club6-workspace.png'});
const info=await p.evaluate(()=>({title:document.title,body:document.body.innerText.slice(0,200).replace(/\n+/g,' | ')}));
console.log('WORKSPACE', JSON.stringify(info).slice(0,300));
await b.close();
