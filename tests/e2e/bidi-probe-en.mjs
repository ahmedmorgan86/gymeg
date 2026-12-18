import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
console.log('URL', p.url());
await p.getByRole('button',{name:/English|العربية/}).first().click().catch(()=>{}); await p.waitForTimeout(2500); await p.screenshot({path:'/downloads/bidi-clubs-390-en.png',fullPage:true});
const info=await p.evaluate(()=>{
  const out=[];
  document.querySelectorAll('h1,h2,p,span,b,strong,div').forEach(e=>{
    const txt=(e.textContent||'').trim();
    if(!/Test Club|delete me|write and restore/i.test(txt)) return;
    if(e.children.length>2) return;
    const r=e.getBoundingClientRect();
    out.push({tag:e.tagName,cls:(e.className||'').toString().slice(0,40),txt:txt.slice(0,80),h:Math.round(r.height),w:Math.round(r.width),html:e.outerHTML.slice(0,220)});
  });
  return out.slice(0,8);
});
console.log('NODES', JSON.stringify(info,null,1).slice(0,2500));
await b.close();
