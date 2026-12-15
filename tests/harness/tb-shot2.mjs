import {chromium} from '@playwright/test';
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [tag, w, h, pct] of [['390', 390, 844, 40], ['1280', 1280, 900, 35]]) {
  for (const [lang, url] of [['ar', 'https://gymeg.com/features'], ['en', 'https://gymeg.com/en/features']]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    const page = await ctx.newPage();
    await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
    await page.waitForTimeout(900);
    await page.evaluate((p) => window.scrollTo(0, Math.round((document.body.scrollHeight * p) / 100)), pct);
    await page.waitForTimeout(600);
    const bar = page.locator('[role="region"]').last();
    const file = `/downloads/tb2-bar-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    out.push({tag, lang, visible: await bar.isVisible(), box: await bar.boundingBox(), file});
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(out));
