import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
p.on('dialog',async d=>{console.log('DIALOG', d.message().slice(0,100)); await d.accept();});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForTimeout(5000);
// plan present?
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/^الاشتراكات والمستحقات$/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(4000);
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/إعداد الباقات/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(2500);
const plans=await p.evaluate(()=>[...document.querySelectorAll('tr,li,article,div')].filter(e=>/باقة الإثبات الأولى/.test(e.innerText||'')&&(e.innerText||'').length<200).slice(0,2).map(e=>(e.innerText||'').replace(/\n+/g,' | ').slice(0,120)));
console.log('NEW_PLAN', JSON.stringify(plans));
// clubs + delete controls
await p.goto('https://gymeg.com/clubs',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(3000);
const cards=await p.evaluate(()=>[...document.querySelectorAll('.commercial-card')].map(c=>({name:(c.querySelector('h2')?.textContent||'').trim().slice(0,40),btns:[...c.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(Boolean).slice(0,8)})));
console.log('CARDS', JSON.stringify(cards).slice(0,900));
await b.close();
