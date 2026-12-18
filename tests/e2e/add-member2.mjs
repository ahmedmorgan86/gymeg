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
await p.waitForTimeout(2000);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
await p.waitForTimeout(5000);
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/^إدارة الأعضاء والحضور$/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(4000);
const preBody=await p.evaluate(()=>document.body.innerText);
console.log('EXISTS_BEFORE', /تجربة عضو رسائل/.test(preBody));
if(!/تجربة عضو رسائل/.test(preBody)){
  await p.getByRole('button',{name:/إضافة عضو جديد/}).first().click();
  await p.waitForTimeout(3000);
  await p.evaluate(()=>{const h=[...document.querySelectorAll('*')].find(e=>/^تسجيل عضو جديد$/.test((e.textContent||'').trim()));let n=h;for(let i=0;i<8;i++){if(!n.parentElement)break;n=n.parentElement;if(n.querySelectorAll('input,select,textarea').length>=4)break;}n.id='MF';});
  const scope=p.locator('#MF');
  const f=scope.locator('input[type=text]');
  await f.nth(0).fill('تجربة عضو رسائل');
  await f.nth(2).fill('01000000000');
  await p.waitForTimeout(500);
  await scope.getByRole('button',{name:/حفظ بيانات العضو والاشتراك/}).first().click();
  await p.waitForTimeout(6000);
  const after=await p.evaluate(()=>document.body.innerText);
  console.log('ADDED', /تجربة عضو رسائل/.test(after));
  console.log('ALERT', (await p.evaluate(()=>[...document.querySelectorAll('[role=alert],.toast,[class*=toast]')].map(e=>e.innerText.trim()).filter(Boolean).join(' ~ ').slice(0,200))));
}
await p.screenshot({path:'/downloads/member-added-list.png'});
// go to member messages
const clicked=await p.evaluate(()=>{const el=[...document.querySelectorAll('button,a')].find(e=>/رسائل الأعضاء/.test((e.textContent||'').trim()));if(el){el.click();return (el.textContent||'').trim();}return null;});
console.log('NAV', clicked);
await p.waitForTimeout(4500);
const ui=await p.evaluate(()=>{
  const sels=[...document.querySelectorAll('select')].map(s=>({name:s.name,opts:[...s.options].map(o=>o.text.trim()).slice(0,8)}));
  const tas=[...document.querySelectorAll('textarea,input[type=text]')].map(e=>({tag:e.tagName,ph:e.placeholder||'',vis:!!e.offsetParent}));
  return {sels,tas,btns:[...document.querySelectorAll('button')].map(e=>(e.textContent||'').trim()).filter(Boolean).slice(0,16)};
});
console.log('UI', JSON.stringify(ui).slice(0,1500));
await p.screenshot({path:'/downloads/member-msg-ui.png'});
await b.close();
