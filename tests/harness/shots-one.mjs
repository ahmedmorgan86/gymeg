import {chromium} from '@playwright/test';
const [base, prefix, name, arPath, enPath] = process.argv.slice(2);
const browser = await chromium.launch({channel: 'chrome'});
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  for (const [lang, path] of [['ar', arPath], ['en', enPath]]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.public-theme', 'light'); } catch {} }, lang);
    const page = await ctx.newPage();
    await page.goto(base + path, {waitUntil: 'domcontentloaded', timeout: 60000});
    await page.waitForTimeout(1500);
    const file = `/downloads/copy-${prefix}-${name}-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    const info = await page.evaluate(() => {
      const cta = document.querySelector('a[href*="register=1"]');
      const price = document.querySelector('[class*="priceLine"]');
      const trust = document.querySelector('[class*="trustLine"]');
      const r = cta ? cta.getBoundingClientRect() : null;
      return {ctaHref: cta ? cta.getAttribute('href') : null, ctaTop: r ? Math.round(r.top) : null, firstScreen: r ? r.top < window.innerHeight : false,
        price: price ? price.textContent.trim().slice(0, 55) : null, trust: trust ? trust.textContent.trim().slice(0, 55) : null};
    });
    console.log(`${name} ${tag} ${lang} | cta=${info.ctaHref} top=${info.ctaTop} firstScreen=${info.firstScreen} | price=${info.price} | trust=${info.trust} | ${file}`);
    await ctx.close();
  }
}
await browser.close();
