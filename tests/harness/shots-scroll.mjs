import {chromium} from '@playwright/test';
const browser = await chromium.launch({channel: 'chrome'});
const targets = [
  ['home-hero', 'https://gymeg.com/', 'https://gymeg.com/en/about', 'hero'],
  ['guide-end', 'https://gymeg.com/guides/windows', 'https://gymeg.com/guides/windows?lang=en', 'end'],
  ['pricing-top', 'https://gymeg.com/pricing', 'https://gymeg.com/en/pricing', 'top'],
  ['demo-top', 'https://gymeg.com/demo', 'https://gymeg.com/demo?lang=en', 'top'],
];
for (const [name, arUrl, enUrl, where] of targets) {
  for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
    for (const [lang, url] of [['ar', arUrl], ['en', enUrl]]) {
      const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
      await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.public-theme', 'light'); } catch {} }, lang);
      const page = await ctx.newPage();
      await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
      await page.waitForTimeout(1200);
      if (where === 'hero') {
        await page.evaluate(() => { const el = document.querySelector('[class*="actions"]'); if (el) el.scrollIntoView({block: 'center'}); });
      } else if (where === 'end') {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      }
      await page.waitForTimeout(700);
      const file = `/downloads/copy2-${name}-${tag}-${lang}.png`;
      await page.screenshot({path: file});
      const info = await page.evaluate(() => {
        const trust = document.querySelector('[class*="trustLine"]');
        const trial = [...document.querySelectorAll('a[href*="register=1"]')].map((a) => (a.textContent || '').trim().slice(0, 40));
        const wa = [...document.querySelectorAll('a[href*="wa.me"]')].length;
        return {trust: trust ? trust.textContent.trim().slice(0, 70) : null, trialLinks: trial.slice(0, 3), waLinks: wa};
      });
      console.log(`${name} ${tag} ${lang} | trust=${info.trust} | trial=${JSON.stringify(info.trialLinks)} | wa=${info.waLinks} | ${file}`);
      await ctx.close();
    }
  }
}
await browser.close();
