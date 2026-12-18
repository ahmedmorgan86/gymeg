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
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(5000);
const r=await p.evaluate(()=>{
  const parse=c=>{const m=c.match(/[\d.]+/g);return m?m.slice(0,3).map(Number):null;};
  const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);};
  const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);};
  const bgOf=e=>{let n=e;while(n){const c=getComputedStyle(n).backgroundColor;const p=parse(c);if(p&&(c.includes('rgb')&&!/rgba\(0, 0, 0, 0\)/.test(c)))return p;n=n.parentElement;}return [255,255,255];};
  const out=[];
  for(const el of document.querySelectorAll('a,span,button,p,small')){
    const t=(el.textContent||'').trim();
    if(!t||t.length>60)continue;
    if(!/تفعيل الحضور دون اتصال|Updates every minute|Open my pass/.test(t))continue;
    const cs=getComputedStyle(el);const fg=parse(cs.color);const bg=bgOf(el);
    if(!fg)continue;
    out.push({t:t.slice(0,28),fg:cs.color,bg:`rgb(${bg.join(',')})`,ratio:Math.round(ratio(fg,bg)*100)/100,fs:cs.fontSize,cls:(el.className||'').toString().slice(0,26)});
  }
  return out;
});
console.log('CONTRAST', JSON.stringify(r).slice(0,700));
await b.close();
