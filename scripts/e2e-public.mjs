// Real-browser check of the public site (read only). Run: npm run e2e:public
// Needs Playwright: `npm i -g playwright` or set PLAYWRIGHT_MODULE to its entry file.
// Target: E2E_BASE_URL (default https://gymeg.com). Writes nothing and signs in nowhere.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const base = (process.env.E2E_BASE_URL || 'https://gymeg.com').replace(/\/$/, '');
let chromium;
try {
  ({ chromium } = process.env.PLAYWRIGHT_MODULE
    ? await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
    : await import('playwright'));
} catch {
  console.error('Playwright is not installed. Run `npm i -g playwright` (or set PLAYWRIGHT_MODULE).');
  process.exit(2);
}

const pages = [
  { path: '/', lang: 'ar', dir: 'rtl' },
  { path: '/en/about', lang: 'en', dir: 'ltr' },
  { path: '/demo', lang: 'ar', dir: 'rtl' },
  { path: '/demo?lang=en', lang: 'en', dir: 'ltr' },
  { path: '/terms', lang: 'ar', dir: 'rtl' },
  { path: '/privacy', lang: 'ar', dir: 'rtl' },
  { path: '/sign-in', lang: 'ar', dir: 'rtl' },
  { path: '/downloads', lang: 'ar', dir: 'rtl', downloads: true },
];
const viewports = [
  { name: 'mobile-390', width: 390, height: 844, isMobile: true },
  { name: 'desktop-1280', width: 1280, height: 800, isMobile: false },
];

const browser = await chromium.launch();
let failures = 0;
for (const vp of viewports) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.isMobile,
    hasTouch: vp.isMobile,
    reducedMotion: 'no-preference',
  });
  for (const spec of pages) {
    const page = await context.newPage();
    const errors = [];
    let bytes = 0;
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('response', async (r) => { try { bytes += (await r.body()).length; } catch {} });
    const label = `${vp.name} ${spec.path}`;
    try {
      const res = await page.goto(base + spec.path, { waitUntil: 'networkidle', timeout: 45000 });
      assert.equal(res?.status(), 200, `status ${res?.status()}`);
      const html = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
      assert.equal(html.lang, spec.lang, 'html lang');
      assert.equal(html.dir, spec.dir, 'html dir');
      assert.ok((await page.locator('h1').count()) >= 1, 'no h1');
      assert.ok(await page.locator('h1').first().isVisible(), 'h1 not visible');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 1, `horizontal overflow ${overflow}px`);
      if (spec.downloads) {
        const links = await page.$$eval('a[href*="/downloads/"]', (as) => as.map((a) => a.href));
        assert.ok(links.length > 0, 'no download links');
        for (const href of [...new Set(links)].slice(0, 6)) {
          const head = await context.request.head(href);
          assert.ok(head.status() < 400, `download ${href} -> ${head.status()}`);
        }
      }
      assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
      console.log(`PASS ${label} (${Math.round(bytes / 1024)} KB)`);
    } catch (e) {
      failures++;
      console.error(`FAIL ${label}: ${e instanceof Error ? e.message : e}`);
    }
    await page.close();
  }
  await context.close();
}
await browser.close();
if (failures) { console.error(`${failures} e2e checks failed against ${base}`); process.exit(1); }
console.log(`All e2e checks passed against ${base}`);
