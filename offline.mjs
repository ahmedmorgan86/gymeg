import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const pw=readFileSync('/tmp/pw2_play.txt','utf8').trim();
const out={steps:[]};
const log=(k,v)=>{out.steps.push([k,v]);console.log(k,JSON.stringify(v).slice(0,300));};
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1280,height:800}});
const page=await ctx.newPage();
page.setDefaultTimeout(25000);
try{
 await page.goto('https://gymeg.com/sign-in',{waitUntil:'domcontentloaded'});
 await page.fill('input[type=email],input[name=email]','u3casd+reception@mail.instinct.com');
 await page.fill('input[type=password],input[name=password]',pw);
 await page.getByRole('button',{name:'تسجيل الدخول'}).click();
 await page.waitForURL(/clubs/,{timeout:25000});
 log('signedIn',page.url());
 await page.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
 await page.waitForURL(/workspace=1/,{timeout:25000});
 await page.getByText('إجمالي الأعضاء').first().waitFor({timeout:30000});
 log('workspace',page.url());
 const info=await page.evaluate(async()=>{
   const r=await fetch('/api/workspace',{cache:'no-store',headers:{'X-GymOS-Tenant':'70304e2f-5a03-4a5e-9bae-baa69b30e923'}});
   const p=await r.json();
   const members=(p.state?.members||[]).filter(m=>!m.archived);
   const cards=(p.state?.cards||[]);
   return {revision:p.revision,members:members.length,role:p.role,first:members.slice(0,3).map(m=>({name:m.name,code:m.code,expires:m.expires})),cardSample:cards.slice(0,2)};
 });
 log('packet',info);
 // enable offline attendance
 await page.getByRole('button',{name:/تفعيل الحضور دون اتصال/}).click();
 await page.waitForTimeout(1200);
 await page.screenshot({path:'/tmp/off-1-modal.png'});
 const submit=page.locator('.modal form button[type=submit], .modal button.primary').first();
 await submit.click();
 await page.waitForTimeout(6000);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByText('إجمالي الأعضاء').first().waitFor({timeout:30000});
 log('offlineEnabled', await page.evaluate(()=>localStorage.getItem('gymos.offline-enabled')));
 await ctx.setOffline(true);
 await page.reload({waitUntil:'domcontentloaded'}).catch(e=>log('reloadErr',String(e).slice(0,80)));
 await page.waitForTimeout(6000);
 const offText=await page.evaluate(()=>document.body.innerText.slice(0,600));
 log('offlineText',offText);
 await page.screenshot({path:'/tmp/off-2-offline.png',fullPage:false});
 const code=info.first?.[0]?.code;
 if(code){
   const input=page.locator('input[placeholder*="باركود"], input[placeholder*="امسح"]').first();
   await input.fill(code);
   await input.press('Enter');
   await page.waitForTimeout(4000);
   log('afterScan',(await page.evaluate(()=>document.body.innerText)).match(/حضور معلق|معلق|دون اتصال|تم/gi)?.slice(0,6));
   await page.screenshot({path:'/tmp/off-3-scan.png'});
 }
 await ctx.setOffline(false);
 await page.waitForTimeout(9000);
 await page.screenshot({path:'/tmp/off-4-back-online.png'});
 log('finalText',(await page.evaluate(()=>document.body.innerText)).match(/متصل|دون اتصال|حضور معلق|جارٍ مزامنة/g)?.slice(0,6));
}catch(e){log('ERROR',String(e).slice(0,400)); await page.screenshot({path:'/tmp/off-err.png'}).catch(()=>{});}
await b.close();
console.log('RESULT '+JSON.stringify(out).slice(0,2500));
