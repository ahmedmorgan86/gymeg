import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const texts=['تجربة 1 — أول رسالة اختبار في محادثة العضو.','تجربة 2 — رسالة اختبار ثانية للتأكد من ترتيب الرسائل.','تجربة 3 — رسالة اختبار ثالثة.','تجربة 4 — رسالة اختبار رابعة.','تجربة 5 — رسالة اختبار خامسة.','تجربة 6 — رسالة اختبار سادسة.','تجربة 7 — رسالة اختبار سابعة.','تجربة 8 — آخر رسالة اختبار، المفروض تظهر عند فتح المحادثة.'];
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
async function signin(){
  await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
  await p.locator('input[name=email]').first().type(U,{delay:3});
  await p.locator('input[name=password]').first().type(P,{delay:3});
  await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
  await p.waitForTimeout(2000);
  await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
  await p.waitForTimeout(5000);
}
async function goMsgs(){
  await p.evaluate(()=>{const el=[...document.querySelectorAll('button,a')].find(e=>/رسائل الأعضاء/.test((e.textContent||'').trim()));if(el)el.click();});
  await p.waitForTimeout(4500);
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await p.waitForTimeout(1000);
}
await signin();
await goMsgs();
await p.getByRole('button',{name:/بدء محادثة جديدة/}).first().click();
await p.waitForTimeout(1500);
const sel=p.locator('select').filter({has:p.locator('option',{hasText:'تجربة'})}).first();
await sel.selectOption({label:/تجربة عضو رسائل/}).catch(async()=>{const i=await p.evaluate(()=>{const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>/تجربة/.test(o.text)));return s?[...s.options].findIndex(o=>/تجربة/.test(o.text)):-1;});console.log('IDX',i);if(i>0)await sel.selectOption({index:i});});
await p.waitForTimeout(2500);
const ta=p.locator('textarea[name=text]').first();
const saveBtn=p.getByRole('button',{name:/حفظ الرد للعضو/}).first();
for(let i=0;i<texts.length;i++){
  await ta.fill(texts[i],{timeout:15000});
  await saveBtn.click({timeout:15000});
  await p.waitForTimeout(1800);
}
const notice=await p.evaluate(()=>document.querySelector('.operation-notice')?.innerText||'');
console.log('NOTICE', notice);
const cnt=await p.evaluate(()=>document.body.innerText.split('تجربة ').length-1);
console.log('OCCURRENCES', cnt);
await p.evaluate(()=>document.querySelector('.sub-panel')?.scrollIntoView({block:'center'}));
await p.waitForTimeout(800);
await p.screenshot({path:'/downloads/wa-sent-1280-ar.png'});
await p.locator('.sub-panel').first().screenshot({path:'/downloads/wa-sent-panel-ar.png'}).catch(e=>console.log('PANELSHOT',e.message.slice(0,50)));
await b.close();
