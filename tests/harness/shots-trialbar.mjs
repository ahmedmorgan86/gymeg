import {chromium} from '@playwright/test';
const prefix = process.argv[2] || 'tb';
const browser = await chromium.launch({channel: 'chrome'});
const pages = [['features', 'https://gymeg.com/features', 'https://gymeg.com/en/features']];
const out = [];
for (const [name, arUrl, enUrl] of pages) {
  for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
    for (const [lang, url] of [['ar', arUrl], ['en', enUrl]]) {
      const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
      await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.public-theme', 'light'); } catch {} }, lang);
      const page = await ctx.newPage();
      await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
      await page.waitForTimeout(1200);
      const bar = page.locator('[role="region"]').last();
      const report = {name, tag, lang};
      report.hiddenAtTop = await bar.isHidden().catch(() => null);
      await page.evaluate(() => window.scrollTo(0, Math.round(document.body.scrollHeight * 0.35)));
      await page.waitForTimeout(700);
      report.visibleMid = await bar.isVisible().catch(() => null);
      report.barBox = await bar.boundingBox().catch(() => null);
      report.launcherBox = await page.locator('.gymeg-embed__button').first().boundingBox().catch(() => null);
      report.whatsappBox = await page.locator('a[href^="https://wa.me/"]').first().boundingBox().catch(() => null);
      const f1 = `/downloads/${prefix}-mid-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: f1});
      out.push({...report, file: f1});
      const line = page.locator('[data-trial-line]').first();
      await line.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      report.barHiddenAtLine = await bar.isHidden().catch(() => null);
      const f2 = `/downloads/${prefix}-line-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: f2});
      out.push({...report, file: f2});
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(600);
      report.barHiddenAtFooter = await bar.isHidden().catch(() => null);
      const f3 = `/downloads/${prefix}-footer-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: f3});
      out.push({...report, file: f3});
      await ctx.close();
    }
  }
}
await browser.close();
console.log(JSON.stringify(out.filter((o) => o.file.includes('-mid-')), null, 1));
