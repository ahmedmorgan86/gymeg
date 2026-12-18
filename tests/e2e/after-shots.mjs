import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [w,h] of [[1280,700],[1024,768]]) {
  for (const lang of ['ar','en']) {
    const p=await b.newPage({viewport:{width:w,height:h}});
    await p.goto('https://gymeg.com'+(lang==='en'?'/en':'/'),{waitUntil:'networkidle',timeout:60000});
    await p.waitForTimeout(2200);
    await p.screenshot({path:`/downloads/after-home-${lang}-${w}x${h}.png`});
    await p.close();
  }
}
await b.close();
