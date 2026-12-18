import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForTimeout(5000);
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/^إدارة الأعضاء والحضور$/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(4000);
await p.getByRole('button',{name:/إضافة عضو جديد/}).first().click();
await p.waitForTimeout(3500);
const dump=await p.evaluate(()=>{
  const h=[...document.querySelectorAll('*')].find(e=>/^تسجيل عضو جديد$/.test((e.textContent||'').trim()));
  let n=h;for(let i=0;i<8;i++){if(!n.parentElement)break;n=n.parentElement;if(n.querySelectorAll('input,select,textarea').length>=4)break;}
  return {noPlans:/مفيش باقات بعد/.test(n.innerText||''),firstPkgField:/اسم أول باقة/.test(n.innerText||''),text:(n.innerText||'').replace(/\n+/g,' | ').slice(0,600)};
});
console.log('FORM', JSON.stringify(dump).slice(0,700));
const opts=await p.evaluate(()=>{const s=document.querySelector('select[name=plan]');return s?[...s.options].map(o=>o.text.trim()):'NOSELECT';});
console.log('PLAN_OPTS', JSON.stringify(opts));
const note=await p.evaluate(()=>{const el=[...document.querySelectorAll('*')].find(e=>/مفيش باقات|اسم أول باقة/.test(e.textContent||'')&&(e.textContent||'').length<400);return el?(el.textContent||'').trim().slice(0,250):'NONE';});
console.log('FIRSTPKG', note);
await p.screenshot({path:'/downloads/club6-member-form.png'});
await b.close();
