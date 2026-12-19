import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h] of [[365,750],[390,844]]){
  const p=await b.newPage({viewport:{width:w,height:h}});
  await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{const hd=document.querySelector('header').getBoundingClientRect();const kids=[...document.querySelector('header').children].map(e=>Math.round(e.getBoundingClientRect().top)).filter(t=>t>0);return {headerH:Math.round(hd.height),rows:new Set(kids).size};});
  console.log('HDR'+w, JSON.stringify(m));
  await p.close();
}
const p=await b.newPage({viewport:{width:1280,height:1000}});
const fs=await import('fs');
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(3000);
await p.getByRole('button',{name:'دخول لوحة النادي'}).first().click();
await p.waitForTimeout(4500);
for(const [w,h,tag] of [[1280,1000,'1280'],[390,844,'390']]){
  await p.setViewportSize({width:w,height:h});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const vis=e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none';};
    const els=[...document.querySelectorAll('button,a,[role=button],input,select,summary')].filter(vis);
    const small=els.filter(e=>{const r=e.getBoundingClientRect();return r.width<44||r.height<44;});
    const contrast=(()=>{const el=[...document.querySelectorAll('button')].find(e=>/تفعيل الحضور دون اتصال/.test((e.textContent||'').trim()));if(!el)return null;const parse=c=>c.match(/[\d.]+/g).slice(0,3).map(Number);const lum=a=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*f(a[0])+0.7152*f(a[1])+0.0722*f(a[2]);};const fg=parse(getComputedStyle(el).color);let n=el,bg=null;while(n){const c=getComputedStyle(n).backgroundColor;if(/rgb\(/.test(c)&&!/rgba\(0, 0, 0, 0\)/.test(c)){bg=parse(c);break;}n=n.parentElement;}if(!bg)return null;const r=(Math.max(lum(fg),lum(bg))+0.05)/(Math.min(lum(fg),lum(bg))+0.05);return Math.round(r*100)/100;})();
    return {targets:els.length,small:small.length,contrast};
  });
  console.log('APP'+tag, JSON.stringify(m));
}
await b.close();
