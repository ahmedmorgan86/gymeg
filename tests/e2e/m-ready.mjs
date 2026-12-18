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
await p.waitForTimeout(2500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
// wait until the workspace packet is really in: the club name in the switcher
await p.waitForFunction(()=>/TEST CLUB/.test((document.querySelector('.workspace-switch')?.textContent)||''),{timeout:30000}).catch(()=>{});
await p.waitForTimeout(1500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.waitForTimeout(500);
async function nav(label){
  await p.getByRole('button',{name:label,exact:true}).click({timeout:10000});
  await p.waitForTimeout(4000);
  return await p.evaluate(()=>[...document.querySelectorAll('nav button[aria-current="page"]')].map(b=>(b.textContent||'').trim()));
}
console.log('NAV_SUBS', JSON.stringify(await nav('الاشتراكات والمستحقات')));
const tabs=await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>t&&t.length<24&&/مستحق|فاتور|تجديد|باق/.test(t)).slice(0,8));
console.log('TABS', JSON.stringify(tabs));
const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/تحصيل المستحقات/.test((e.textContent||'').trim()));if(el){el.click();return (el.textContent||'').trim();}return null;});
console.log('TAB_CLICK', t);
await p.waitForTimeout(3500);
const st=await p.evaluate(()=>({pressed:[...document.querySelectorAll('button[aria-pressed]')].map(x=>({t:(x.textContent||'').trim().slice(0,18),on:x.getAttribute('aria-pressed')})).slice(0,3),rows:document.querySelectorAll('table tbody tr').length,hasAll:/كل الفواتير/.test(document.body.innerText)}));
console.log('DUES', JSON.stringify(st));
await p.screenshot({path:'/downloads/m-dues-fixed-1280.png'});
const openBtn=p.getByRole('button',{name:/عرض \/ تحصيل \/ إيصال/}).first();
const n=await openBtn.count();
console.log('OPEN_BTN', n);
if(n){await openBtn.click();await p.waitForTimeout(2500);
 const pan=await p.evaluate(()=>{const el=document.querySelector('[aria-labelledby="dues-panel-title"]');if(!el)return{found:false};const r=el.getBoundingClientRect();const txt=(el.innerText||'').replace(/\n+/g,' | ');return{found:true,w:Math.round(r.width),x:Math.round(r.x),y:Math.round(r.y),fields:{member:/العضو/.test(txt),plan:/الباقة/.test(txt),due:/الاستحقاق/.test(txt),balance:/المتبقي/.test(txt),amount:/المبلغ|قسط/.test(txt)},head:txt.slice(0,200)};});
 console.log('PANEL1280', JSON.stringify(pan).slice(0,500));
 await p.screenshot({path:'/downloads/m-dues-fixed-panel-1280.png'});
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(1500);
 const p390=await p.evaluate(()=>{const el=document.querySelector('[aria-labelledby="dues-panel-title"]');if(!el)return{found:false};const r=el.getBoundingClientRect();return{found:true,w:Math.round(r.width),vw:window.innerWidth,y:Math.round(r.y),h:Math.round(r.height)};});
 console.log('PANEL390', JSON.stringify(p390));
 await p.screenshot({path:'/downloads/m-dues-fixed-panel-390.png'});
}
await b.close();
