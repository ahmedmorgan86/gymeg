import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:1280,height:1000}});
const p=await ctx.newPage();
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.evaluate(()=>{const b=[...document.querySelectorAll('details.nav-group button[aria-label]')].find(x=>/إدارة الأعضاء والحضور/.test(x.getAttribute('aria-label')||''));if(b)b.click();});
await p.waitForTimeout(3500);
await p.evaluate(()=>{const r=[...document.querySelectorAll('table tbody tr')].find(x=>/تجربة عضو رسائل/.test(x.innerText));const btn=r&&r.querySelector('button');if(btn)btn.click();});
await p.waitForTimeout(2500);
await p.getByRole('button',{name:/تطبيق الموبايل والـ PIN/}).first().click();
await p.waitForTimeout(1500);
const href=await p.evaluate(()=>{const a=[...document.querySelectorAll('a')].find(e=>/معاينة تطبيق العضو/.test(e.textContent||''));return a?a.getAttribute('href'):null;});
const t=await ctx.newPage();
await t.setViewportSize({width:390,height:844});
await t.goto('https://gymeg.com'+href,{waitUntil:'networkidle',timeout:60000});
await t.waitForTimeout(2500);
const tb=t.getByRole('button',{name:'حضوري',exact:true}).first();
if(await tb.count()){await tb.click();await t.waitForTimeout(2500);}
const m=await t.evaluate(()=>{
  const g=document.querySelector('.member-consistency-grid');if(!g)return{grid:false};
  const cells=[...g.querySelectorAll('span')];const f=cells[0].getBoundingClientRect();const l=cells[cells.length-1].getBoundingClientRect();
  return {grid:true,cells:cells.length,first:{w:Math.round(f.width),h:Math.round(f.height)},last:{w:Math.round(l.width),h:Math.round(l.height),x:Math.round(l.x),y:Math.round(l.y)},filled:cells.filter(c=>c.getAttribute('data-filled')==='1').length};
});
console.log('GRID390', JSON.stringify(m));
const box=await t.evaluate(()=>{const s=document.querySelector('.member-consistency');if(!s)return null;const r=s.getBoundingClientRect();return {x:0,y:Math.max(0,Math.round(r.top-20)),w:390,h:Math.min(844,Math.round(r.height+60))};});
await t.screenshot({path:'/downloads/grid-squares-390.png',fullPage:true});
const el=await t.locator('.member-consistency').first();
if(await el.count()){await el.screenshot({path:'/downloads/grid-card-390.png'}).catch(()=>{});}
await b.close();
