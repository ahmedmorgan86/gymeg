import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const lang of ['ar','en']) {
  const p=await b.newPage({viewport:{width:390,height:844}});
  await p.goto('https://gymeg.com'+(lang==='en'?'/en':'/'),{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(2000);
  await p.screenshot({path:`/downloads/before-home-${lang}-390x844.png`});
  await p.close();
}
await b.close();
