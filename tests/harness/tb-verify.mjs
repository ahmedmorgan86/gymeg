import {chromium} from '@playwright/test';
const browser = await chromium.launch({channel: 'chrome'});
const rows = [];
for (const [tag, w, h] of [['390', 390, 844], ['1280', 1280, 900]]) {
  for (const [lang, url] of [['ar', 'https://gymeg.com/features'], ['en', 'https://gymeg.com/en/features']]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    const page = await ctx.newPage();
    await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
    await page.waitForTimeout(1000);
    const bar = page.locator('[role="region"]').last();
    const r = {tag, lang};
    r.hiddenAtTop = await bar.isHidden();
    await page.evaluate(() => window.scrollTo(0, Math.round(document.body.scrollHeight * 0.35)));
    await page.waitForTimeout(600);
    r.visibleMid = await bar.isVisible();
    const bb = await bar.boundingBox();
    const lb = await page.locator('.gymeg-embed__button').first().boundingBox();
    const wb = await page.locator('a[href^="https://wa.me/"]').first().boundingBox();
    r.bar = bb && `${Math.round(bb.x)},${Math.round(bb.y)} ${Math.round(bb.width)}x${Math.round(bb.height)}`;
    r.launcher = lb && `${Math.round(lb.x)},${Math.round(lb.y)} ${Math.round(lb.width)}x${Math.round(lb.height)}`;
    r.whatsapp = wb && `${Math.round(wb.x)},${Math.round(wb.y)} ${Math.round(wb.width)}x${Math.round(wb.height)}`;
    r.gapRight = lb && bb ? Math.round(lb.x - (bb.x + bb.width)) : null;
    r.gapLeft = wb && bb ? Math.round(bb.x - (wb.x + wb.width)) : null;
    const line = page.locator('[data-trial-line]').first();
    await line.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    r.hiddenAtLine = await bar.isHidden();
    r.lineText = (await line.innerText()).replace(/\s+/g, ' ').slice(0, 80);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    r.hiddenAtFooter = await bar.isHidden();
    const fl = page.locator('footer a').first();
    r.footerLinkVisible = await fl.isVisible();
    const box = await fl.boundingBox();
    r.footerLinkTop = box && Math.round(box.y);
    rows.push(r);
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(rows, null, 1));
