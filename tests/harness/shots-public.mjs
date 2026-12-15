import {chromium} from '@playwright/test';
const prefix = process.argv[2] || 'before';
const browser = await chromium.launch({channel: 'chrome'});
const pages = [
  ['home', 'https://gymeg.com/', 'https://gymeg.com/en/about'],
  ['features', 'https://gymeg.com/features', 'https://gymeg.com/en/features'],
  ['pricing', 'https://gymeg.com/pricing', 'https://gymeg.com/en/pricing'],
  ['demo', 'https://gymeg.com/demo', 'https://gymeg.com/demo?lang=en'],
  ['guide-windows', 'https://gymeg.com/guides/windows', 'https://gymeg.com/guides/windows?lang=en'],
];
const out = [];
for (const [name, arUrl, enUrl] of pages) {
  for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
    for (const [lang, url] of [['ar', arUrl], ['en', enUrl]]) {
      const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
      await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.public-theme', 'light'); } catch {} }, lang);
      const page = await ctx.newPage();
      await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
      await page.waitForTimeout(1200);
      const file = `/downloads/copy-${prefix}-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: file});
      const h1 = await page.locator('h1').first().innerText().catch(() => '');
      out.push({name, tag, lang, h1: h1.slice(0, 40), file});
      await ctx.close();
    }
  }
}
await browser.close();
for (const r of out) console.log(`${r.name} ${r.tag} ${r.lang} -> ${r.file} | h1: ${r.h1}`);
