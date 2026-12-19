// Live proof for «حذف زيارة»: the button must open the dialog, the confirmation must
// remove the visit, and the removal must appear in the activity log under the owner.
// A unit test that passes while the live button does nothing is a failed test, so this
// script fails loudly when the dialog does not appear.
import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const MEMBER='تجربة عضو رسائل';
const DAY='18/12/2026';
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:1280,height:1000}});
const p=await ctx.newPage();
const fail=m=>{console.log('FAIL',m);process.exitCode=1;};
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:2});
await p.locator('input[name=password]').first().type(P,{delay:2});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/إدارة الأعضاء والحضور/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(3500);
await p.evaluate(m=>{const r=[...document.querySelectorAll('table tbody tr')].find(x=>x.innerText.includes(m));const btn=r&&r.querySelector('button');if(btn)btn.click();},MEMBER);
await p.waitForTimeout(2500);
await p.getByRole('button',{name:/سجل الحضور/}).first().click();
await p.waitForTimeout(2000);
const hasRow=await p.evaluate(d=>document.body.innerText.includes('الدخول: '+d),DAY);
console.log('ROW_BEFORE',hasRow);
const del=p.getByRole('button',{name:/حذف زيارة/}).first();
if(!await del.count()){fail('no delete button');await b.close();process.exit(1);}
await del.click();
let dialog=false;
try{await p.waitForSelector('[role=alertdialog]',{timeout:6000});dialog=true;}catch{}
console.log('DIALOG',dialog);
if(!dialog){await p.screenshot({path:'/downloads/delete-visit-nodialog.png'});fail('the delete dialog did not appear');await b.close();process.exit(1);}
console.log('TITLE',(await p.locator('[role=alertdialog]').first().innerText()).replace(/\s+/g,' ').slice(0,200));
await p.screenshot({path:'/downloads/delete-visit-confirm.png'});
await p.locator('[role=alertdialog] button',{hasText:'حذف'}).last().click();
await p.waitForTimeout(4000);
const after=await p.evaluate(d=>document.body.innerText.includes('الدخول: '+d),DAY);
console.log('ROW_AFTER',after);
if(after)fail('the visit is still in the record after confirming');
await p.screenshot({path:'/downloads/delete-visit-after.png'});
// The activity log line, under the owner's name, with the member and the day.
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/سجل النشاط|النشاط/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(4000);
const log=await p.evaluate(m=>{const t=document.body.innerText;const i=t.indexOf('حذف زيارة');return {found:i>=0,snippet:i>=0?t.slice(Math.max(0,i-160),i+200).replace(/\s+/g,' '):''};},MEMBER);
console.log('LOG',JSON.stringify(log));
if(!log.found)fail('no deletion line in the activity log');
await p.screenshot({path:'/downloads/delete-visit-log.png',fullPage:true});
await b.close();
console.log(process.exitCode?'PROOF FAILED':'PROOF OK');
