import {chromium} from '@playwright/test';
const browser = await chromium.launch({channel: 'chrome'});
for (const [tag, w, h] of [['390', 390, 844], ['1280', 1280, 900]]) {
  const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  await page.goto('https://gymeg.com/features', {waitUntil: 'domcontentloaded', timeout: 60000});
  await page.waitForTimeout(800);
  const total = await page.evaluate(() => document.body.scrollHeight);
  const bar = page.locator('[role="region"]').last();
  const rows = [];
  for (let pct = 10; pct <= 95; pct += 5) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round((total * pct) / 100));
    await page.waitForTimeout(350);
    const vis = await bar.isVisible();
    const lines = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('[data-trial-line]')) {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) out.push(Math.round(r.top));
      }
      return out;
    });
    const footerIn = await page.evaluate(() => {
      const f = document.querySelector('footer');
      if (!f) return null;
      const r = f.getBoundingClientRect();
      return r.top < innerHeight;
    });
    rows.push({pct, visible: vis, linesInView: lines, footerIn});
  }
  console.log(tag, JSON.stringify(rows));
  await ctx.close();
}
await browser.close();
