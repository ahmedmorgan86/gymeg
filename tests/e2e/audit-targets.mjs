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
await p.waitForTimeout(5000);
for(const [w,h,tag] of [[1280,1000,'1280'],[390,844,'390']]){
  await p.setViewportSize({width:w,height:h});
  await p.waitForTimeout(1500);
  const m=await p.evaluate(()=>{
    const vis=e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&parseFloat(cs.opacity)>0.1;};
    const els=[...document.querySelectorAll('button,a,[role=button],input,select,summary')].filter(vis);
    const small=els.map(e=>{const r=e.getBoundingClientRect();return {t:(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,22),w:Math.round(r.width),h:Math.round(r.height)};}).filter(x=>x.w<44||x.h<44);
    const texts=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&vis(e)&&(e.textContent||'').trim());
    const sizes={};
    let under12=0;
    for(const e of texts){const fs=parseFloat(getComputedStyle(e).fontSize);sizes[fs]=(sizes[fs]||0)+1;if(fs<12)under12++;}
    return {targets:els.length,small:small.length,smallSample:small.slice(0,6),fontSizes:Object.keys(sizes).length,under12,runs:texts.length,sizeList:Object.keys(sizes).sort((a,b)=>a-b)};
  });
  console.log('AUDIT'+tag, JSON.stringify(m).slice(0,700));
}
await b.close();
