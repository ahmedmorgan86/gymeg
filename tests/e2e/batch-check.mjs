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
await p.waitForTimeout(1500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForTimeout(5000);
// 1. member form: package inside the save
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/^إدارة الأعضاء والحضور$/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(4000);
await p.getByRole('button',{name:/إضافة عضو جديد/}).first().click();
await p.waitForTimeout(3500);
const form=await p.evaluate(()=>{const h=[...document.querySelectorAll('*')].find(e=>/^تسجيل عضو جديد$/.test((e.textContent||'').trim()));let n=h;for(let i=0;i<8;i++){if(!n.parentElement)break;n=n.parentElement;if(n.querySelectorAll('input,select,textarea').length>=4)break;}const txt=n.innerText;return {hasPlan:/الباقة/.test(txt),planSelect:!!n.querySelector('select[name=plan]'),planOptions:[...(n.querySelector('select[name=plan]')?.options??[])].map(o=>o.text.trim()).slice(0,6),firstPackageCtl:[...n.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).filter(t=>/باقة|اشتراك/.test(t)).slice(0,4)};});
console.log('MEMBER_FORM', JSON.stringify(form));
await p.getByRole('button',{name:/إتمام وإغلاق|إغلاق/}).first().click().catch(()=>{});
await p.waitForTimeout(1500);
// 2. dues: default filter
await p.evaluate(()=>{const el=[...document.querySelectorAll('button,a')].find(e=>/^التحصيل$|^المستحقات/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(4000);
const dues=await p.evaluate(()=>{const btns=[...document.querySelectorAll('button[aria-pressed]')].map(b=>({t:(b.textContent||'').trim(),on:b.getAttribute('aria-pressed')}));return {filters:btns.slice(0,4),body:/كل الفواتير/.test(document.body.innerText)};});
console.log('DUES', JSON.stringify(dues));
await b.close();
