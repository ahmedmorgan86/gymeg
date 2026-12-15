import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
const ar = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
const en = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  for (const [base, lang] of [[ar.url, 'ar'], [en.url, 'en']]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    await ctx.addInitScript((l) => { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.member-theme', 'dark'); }, lang);
    const page = await ctx.newPage();
    await page.goto(base + '?mode=auth&lang=' + lang);
    await page.locator('.member-login .pin-box').first().waitFor({timeout: 20000});
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => ({
      dark: document.documentElement.getAttribute('data-theme') || document.body.className,
      bg: getComputedStyle(document.body).backgroundColor,
      boxes: document.querySelectorAll('.member-login .pin-box').length,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    const file = `/downloads/pin-signin-dark-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    out.push({tag, lang, ...info, file});
    await ctx.close();
  }
}
await browser.close(); await ar.close(); await en.close();
console.log(JSON.stringify(out, null, 1));
