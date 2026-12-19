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
await p.waitForTimeout(1200);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.waitForTimeout(400);
// renewal tab
await p.getByRole('button',{name:'الاشتراكات والمستحقات',exact:true}).click();
await p.waitForTimeout(3500);
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/اشتراك وتجديد/.test((e.textContent||'').trim()));if(el)el.click();});
await p.waitForTimeout(2500);
const sels=await p.evaluate(()=>[...document.querySelectorAll('select')].map(s=>({name:s.name,opts:[...s.options].map(o=>o.text.trim().slice(0,20)).slice(0,4)})));
console.log('RENEW_SELECTS', JSON.stringify(sels).slice(0,400));
const ms=p.locator('select').first();
const o=await ms.locator('option').allTextContents();
const i=o.findIndex(x=>/تجربة عضو رسائل/.test(x));
if(i>0){await ms.selectOption({index:i});await p.waitForTimeout(3000);}
const ps=p.locator('select[name=plan]').first();
if(await ps.count()){const po=await ps.locator('option').allTextContents();const pi=po.findIndex(x=>x.trim()&&!/اختر باقة/.test(x));if(pi>0){await ps.selectOption({index:pi});console.log('PLAN',po[pi].trim());await p.waitForTimeout(2500);}}
await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(b=>/اشتراك أو تجديد|اعتماد/.test((b.textContent||'').trim())&&b.getBoundingClientRect().top>600);if(el)el.scrollIntoView({block:'center'});else window.scrollTo(0,document.body.scrollHeight);});
await p.waitForTimeout(900);
await p.screenshot({path:'/downloads/m2-renew-plan.png',fullPage:false});
const prev=await p.evaluate(()=>{const el=[...document.querySelectorAll('*')].find(e=>/تبدأ/.test(e.textContent||'')&&/تنتهي/.test(e.textContent||'')&&(e.textContent||'').length<300);return el?(el.textContent||'').replace(/\n+/g,' | ').slice(0,220):'NONE';});
console.log('PREVIEW', JSON.stringify(prev));
// attendance
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.getByRole('button',{name:'الحضور',exact:true}).click();
await p.waitForTimeout(4000);
await p.screenshot({path:'/downloads/m3-attendance.png',fullPage:false});
const att=await p.evaluate(()=>({head:document.body.innerText.slice(0,120).replace(/\n+/g,' | '),hasManual:/تسجيل حضور|يدوي/.test(document.body.innerText)}));
console.log('ATT', JSON.stringify(att));
await b.close();
