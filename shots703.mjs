import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args:['--no-sandbox'] });
const shots = [
  ['390-ar','https://gymeg.com/',390,844],
  ['390-en','https://gymeg.com/en',390,844],
  ['1280-ar','https://gymeg.com/',1280,900],
  ['1280-en','https://gymeg.com/en',1280,900],
];
for (const [tag,url,w,h] of shots) {
  const ctx = await b.newContext({ viewport:{width:w,height:h}, bypassCSP:true, extraHTTPHeaders:{'cache-control':'no-cache'} });
  const p = await ctx.newPage();
  await p.goto(url,{waitUntil:'networkidle',timeout:60000}).catch(e=>console.log(tag,'goto warn',e.message));
  await p.waitForTimeout(2500);
  const info = await p.evaluate(() => {
    const el = document.querySelector('.gymeg-embed__caption');
    const cs = el ? getComputedStyle(el) : null;
    return { innerWidth: window.innerWidth, caption: el ? {display: cs.display, rect: el.getBoundingClientRect().width} : null };
  });
  const file = `/downloads/w703-${tag}-${Date.now()}.png`;
  await p.screenshot({path:file, fullPage:false});
  console.log(tag, JSON.stringify(info), file);
  await ctx.close();
}
await b.close();
