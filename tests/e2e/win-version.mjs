import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
for(const u of ['https://gymeg.com/downloads/windows','https://gymeg.com/windows-install']){
  await p.goto(u,{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(1200);
  const info=await p.evaluate(()=>{
    const t=document.body.innerText;
    const vers=[...new Set((t.match(/1\.1\.[0-9]+/g)||[]))];
    const links=[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>/release|\.exe|\.msi|download/i.test(h||'')).slice(0,4);
    return {url:location.href,vers,links,head:t.slice(0,160).replace(/\n+/g,' | ')};
  });
  console.log('PAGE', JSON.stringify(info).slice(0,600));
}
await b.close();
