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
await t.goto('https://gymeg.com'+href,{waitUntil:'networkidle',timeout:60000});
await t.waitForTimeout(2500);
const tb=t.getByRole('button',{name:'حضوري',exact:true}).first();
if(await tb.count()){await tb.click();await t.waitForTimeout(2500);}
const m=await t.evaluate(()=>{
  const grid=document.querySelector('.member-consistency-grid');
  if(!grid)return {grid:false};
  const cells=[...grid.querySelectorAll('span')];
  const first=cells[0], last=cells[cells.length-1];
  const r1=first.getBoundingClientRect(), r2=last.getBoundingClientRect(), rg=grid.getBoundingClientRect();
  const cs=e=>{const c=getComputedStyle(e);return {bg:c.backgroundColor,op:c.opacity,vis:c.visibility,disp:c.display,w:c.width,h:c.height,border:c.borderWidth,overflow:c.overflow,pos:c.position};};
  const parentCs=cs(grid.parentElement);
  return {grid:true,cells:cells.length,gridRect:{w:Math.round(rg.width),h:Math.round(rg.height)},
    first:{w:Math.round(r1.width),h:Math.round(r1.height),x:Math.round(r1.x),y:Math.round(r1.y)},
    last:{w:Math.round(r2.width),h:Math.round(r2.height),x:Math.round(r2.x),y:Math.round(r2.y)},
    firstStyle:cs(first),gridStyle:cs(grid),parentStyle:parentCs,
    filledStyle:cs(cells.find(c=>c.getAttribute('data-filled')==='1')||first)};
});
console.log('VIS', JSON.stringify(m).slice(0,900));
await b.close();
