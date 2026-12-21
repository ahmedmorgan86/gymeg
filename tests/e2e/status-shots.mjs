import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const lang of ['ar','en']) {
  const p=await b.newPage({viewport:{width:1280,height:900}});
  await p.goto('https://gymeg.com/status'+(lang==='en'?'?lang=en':''),{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(2000);
  const t=await p.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(0,300));
  console.log(lang, t);
  await p.screenshot({path:`/downloads/status-${lang}.png`,fullPage:false});
  await p.close();
}
for (const u of ['/platform/errors','/platform/health']) {
  const r=await fetch('https://gymeg.com'+u,{redirect:'manual'});
  console.log(u, r.status, (r.headers.get('location')||'').slice(0,60));
}
await b.close();
