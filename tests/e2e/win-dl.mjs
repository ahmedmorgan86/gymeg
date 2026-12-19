import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({acceptDownloads:true});
const p=await ctx.newPage();
p.on('pageerror',e=>console.log('PAGEERROR',e.message.slice(0,120)));
try{
  await p.goto('https://gymeg.com/downloads/windows',{waitUntil:'commit',timeout:45000});
  await p.waitForTimeout(6000);
  const info=await p.evaluate(()=>({url:location.href,title:document.title,vers:[...new Set((document.body.innerText.match(/1\.1\.[0-9]+/g)||[]))],links:[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>/\.exe|releases/i.test(h||'')).slice(0,3)}));
  console.log('INFO', JSON.stringify(info).slice(0,500));
}catch(e){console.log('NAVFAIL', e.message.split('\n')[0].slice(0,150));}
await b.close();
