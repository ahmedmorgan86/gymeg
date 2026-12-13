import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
import {ASSISTANT} from './define.mjs';
const browser = await chromium.launch(process.env.E2E_CHANNEL ? {channel: process.env.E2E_CHANNEL} : {});
for (const lang of ['ar','en']) {
  const srv = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang, dir: lang==='en'?'ltr':'rtl'});
  const ctx = await browser.newContext({viewport:{width:390,height:844}, locale: lang==='ar'?'ar-EG':'en'});
  const page = await ctx.newPage();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript((l)=>localStorage.setItem('gymos.language', l), lang);
  await page.goto(srv.url + '?role=owner&assistant=1');
  await page.waitForTimeout(1400);
  await page.evaluate(() => { for (const el of document.querySelectorAll('*')) { const cs=getComputedStyle(el); if (/auto|scroll/.test(cs.overflowY) && el.scrollHeight>el.clientHeight+20) el.scrollTop=el.scrollHeight; } window.scrollTo(0, document.documentElement.scrollHeight); });
  await page.waitForTimeout(400);
  console.log(lang, JSON.stringify(await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b)=>/مساعد|assistant/i.test((b.getAttribute('aria-label')||'')+' '+(b.textContent||'')));
    const r = btn.getBoundingClientRect();
    const hits = [...document.querySelectorAll('button,a[href]')].filter((b)=>b!==btn).map((b)=>({b, q:b.getBoundingClientRect()})).filter(({q})=>Math.min(q.right,r.right)>Math.max(q.left,r.left)&&Math.min(q.bottom,r.bottom)>Math.max(q.top,r.top)).map(({b,q})=>({txt:(b.textContent||'').trim().slice(0,24), rect:[Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)]}));
    return {launcher:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], hits};
  })));
  await ctx.close(); await srv.close();
}
await browser.close();
