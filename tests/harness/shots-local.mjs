import {chromium} from '@playwright/test';
const base = process.argv[2] || 'http://127.0.0.1:3100';
const prefix = process.argv[3] || 'after';
const pages = [
  ['home', '/', '/en/about'],
  ['pricing', '/pricing', '/en/pricing'],
  ['demo', '/demo', '/demo?lang=en'],
];
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [name, arPath, enPath] of pages) {
  for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
    for (const [lang, path] of [['ar', arPath], ['en', enPath]]) {
      const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
      await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.public-theme', 'light'); } catch {} }, lang);
      const page = await ctx.newPage();
      await page.goto(base + path, {waitUntil: 'domcontentloaded', timeout: 90000});
      await page.waitForTimeout(2500);
      const file = `/downloads/copy-${prefix}-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: file});
      const info = await page.evaluate(() => {
        const cta = document.querySelector('a[href*="register=1"]');
        const price = document.querySelector('[class*="priceLine"]');
        const trust = document.querySelector('[class*="trustLine"]');
        const r = cta ? cta.getBoundingClientRect() : null;
        return {
          ctaHref: cta ? cta.getAttribute('href') : null,
          ctaTop: r ? Math.round(r.top) : null,
          ctaInFirstScreen: r ? r.top < window.innerHeight : false,
          price: price ? price.textContent.trim().slice(0, 60) : null,
          trust: trust ? trust.textContent.trim().slice(0, 60) : null,
        };
      });
      out.push({name, tag, lang, ...info, file});
      await ctx.close();
    }
  }
}
await browser.close();
for (const r of out) console.log(`${r.name} ${r.tag} ${r.lang} | cta=${r.ctaHref} top=${r.ctaTop} firstScreen=${r.ctaInFirstScreen} | price=${r.price} | trust=${r.trust} | ${r.file}`);
