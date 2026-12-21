import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto('https://gymeg.com/member',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const t=await p.evaluate(()=>({txt:document.body.innerText.replace(/\s+/g,' ').slice(0,220),inputs:[...document.querySelectorAll('input')].map(i=>({n:i.name||i.type,ph:i.placeholder}))}));
console.log('MEMBER_LOGIN', JSON.stringify(t).slice(0,400));
await p.screenshot({path:'/downloads/member-login.png'});
await b.close();
