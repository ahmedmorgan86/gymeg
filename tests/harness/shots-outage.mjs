import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
const prefix = process.argv[2] || 'outage';
const out = [];
for (const lang of ['ar', 'en']) {
  const built = await bundle('service-down.tsx', {lang, globalCss: true});
  const server = await serveBundle(built);
  const browser = await chromium.launch({channel: 'chrome'});
  for (const [tag, w, h] of [['390', 390, 844], ['1280', 1280, 900]]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    const page = await ctx.newPage();
    await page.goto(`${server.url}?lang=${lang}&theme=dark`, {waitUntil: 'load', timeout: 60000});
    await page.waitForTimeout(900);
    const file = `/downloads/${prefix}-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 160);
    out.push({lang, tag, file, text});
    await ctx.close();
  }
  await browser.close();
  await server.close();
}
console.log(JSON.stringify(out, null, 1));
