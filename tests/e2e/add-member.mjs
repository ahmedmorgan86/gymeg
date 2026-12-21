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
await p.getByRole('button',{name:/إضافة عضو جديد/}).first().click();
await p.waitForTimeout(3500);
const info=await p.evaluate(()=>{
  const h=[...document.querySelectorAll('*')].find(e=>/^تسجيل عضو جديد$/.test((e.textContent||'').trim()));
  if(!h) return {err:'noheading'};
  let n=h;
  for(let i=0;i<8;i++){ if(!n.parentElement) break; n=n.parentElement; if(n.querySelectorAll('input,select,textarea').length>=4) break; }
  n.id='MF';
  const out=[];
  n.querySelectorAll('input,select,textarea').forEach((e,i)=>{
    let lab='';
    const l=e.closest('label'); if(l) lab=(l.textContent||'').trim().slice(0,30);
    if(!lab && e.previousElementSibling) lab=(e.previousElementSibling.textContent||'').trim().slice(0,30);
    out.push({i,tag:e.tagName,type:e.type,name:e.name||'',ph:e.placeholder||'',lab,dis:e.disabled});
  });
  return {count:out.length,fields:out.slice(0,30),btns:[...n.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).slice(0,12)};
});
console.log('FORM', JSON.stringify(info).slice(0,2200));
await p.screenshot({path:'/downloads/add-member-form.png'});
const scope=p.locator('#MF');
const byLabel=async(re)=>{const n=await scope.locator('input[type=text],input[type=tel],input:not([type])').count();for(let i=0;i<n;i++){const el=scope.locator('input[type=text],input[type=tel],input:not([type])').nth(i);const ctx=await el.evaluate(e=>{const l=e.closest('label');const pv=e.previousElementSibling;return ((l?l.textContent:'')+' '+(pv?pv.textContent:'')+' '+(e.placeholder||'')).trim();}).catch(()=>'');if(re.test(ctx))return el;}return null;};
const nameEl=await byLabel(/الاسم|اسم العضو/);
const phoneEl=await byLabel(/هاتف|جوال|موبايل|رقم/);
console.log('MATCH', !!nameEl, !!phoneEl);
if(nameEl){await nameEl.fill('تجربة عضو رسائل').catch(e=>console.log('NAMEFILL',e.message.slice(0,60)));}
if(phoneEl){await phoneEl.fill('01000000000').catch(e=>console.log('PHONEFILL',e.message.slice(0,60)));}
await p.waitForTimeout(800);
await p.screenshot({path:'/downloads/add-member-filled.png'});
await b.close();
