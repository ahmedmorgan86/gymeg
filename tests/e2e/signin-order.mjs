import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
const order=await p.evaluate(()=>{const els=[...document.querySelectorAll('a,button,input')].map(e=>({tag:e.tagName,txt:(e.textContent||'').trim().slice(0,30),ph:e.placeholder||'',top:Math.round(e.getBoundingClientRect().top)})).filter(x=>x.top>0&&(x.txt||x.ph));return els.slice(0,8);});
console.log('ORDER', JSON.stringify(order));
await p.screenshot({path:'/downloads/signin-1280.png'});
await b.close();
