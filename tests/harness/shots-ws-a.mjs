import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
const built = await bundle('workspace.tsx', {lang: 'ar', globalCss: true});
const server = await serveBundle(built);
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [tag, w, h] of [['390', 390, 844], ['1280', 1280, 900]]) {
  const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  await page.goto(`${server.url}?role=owner`, {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(1500);
  const file = `/downloads/ws-a-${tag}.png`;
  await page.screenshot({path: file});
  const h1 = await page.locator('h1, [role="heading"]').first().innerText().catch(() => '');
  out.push({tag, file, h1: h1.slice(0, 80)});
  await ctx.close();
}
await browser.close();
await server.close();
console.log(JSON.stringify(out, null, 1));
