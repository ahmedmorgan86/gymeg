// Screens for a pull request, captured inside CI so a UI change can be looked at without a
// Vercel preview (branch previews are off) and without a local build.
//
//   SCREENS_BASE=http://127.0.0.1:3000 SCREENS_ROUTES=/sign-in,/member node tests/e2e/screens.mjs
//
// Every route is captured at 390 and 1280, Arabic and English, light and dark. A capture that is
// blank, that threw on the page, or that came back smaller than a readable screen fails the run:
// an empty picture is not evidence.
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';

const BASE = process.env.SCREENS_BASE ?? 'http://127.0.0.1:3000';
const OUT = process.env.SCREENS_OUT ?? 'tests/e2e/screens';
const ROUTES = (process.env.SCREENS_ROUTES ?? '/,/pricing,/sign-in,/member')
  .split(',').map(r => r.trim()).filter(Boolean);
const VIEWPORTS = [{width: 390, height: 844, name: '390'}, {width: 1280, height: 900, name: '1280'}];
const LANGS = ['ar', 'en'];
const THEMES = ['light', 'dark'];
const MIN_BYTES = 8_000;

// The marketing pages select language on the server, rather than reading the browser preference.
// The panel fixtures use query parameters; the member app uses its own saved appearance.
const localizedPaths = [['/', '/en/about'], ['/features', '/en/features'], ['/pricing', '/en/pricing'], ['/faq', '/en/faq']];
function captureUrl(route, lang, theme) {
  const url = new URL(BASE + route);
  const pair = localizedPaths.find(paths => paths.includes(url.pathname));
  if (pair) url.pathname = pair[lang === 'en' ? 1 : 0];
  if (url.pathname === '/panel-fixture' || url.pathname === '/sign-in' || url.pathname === '/demo') {
    url.searchParams.set('lang', lang);
  }
  if (url.pathname === '/panel-fixture') url.searchParams.set('theme', theme);
  return url;
}

await mkdir(OUT, {recursive: true});
const browser = await chromium.launch({channel: 'chrome'});
const failures = [];
let count = 0;

for (const route of ROUTES) {
  for (const viewport of VIEWPORTS) {
    for (const lang of LANGS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({viewport: {width: viewport.width, height: viewport.height}, colorScheme: theme});
        await context.addInitScript(([l, t]) => {
          localStorage.setItem('gymos.language', l);
          localStorage.setItem('gymos.public-theme', t);
          localStorage.setItem('gymos.member-theme', t);
        }, [lang, theme]);
        const page = await context.newPage();
        const errors = [];
        const resourceErrors = [];
        page.on('pageerror', e => errors.push(e.message));
        // A gated screen answers 401 for its own data before it paints, and that is the screen we
        // came to look at. Resource errors are recorded in the report; only a 5xx fails the run.
        page.on('console', m => {
          if (m.type() !== 'error') return;
          const text = m.text();
          if (/Failed to load resource/.test(text)) resourceErrors.push(text);
          else errors.push(text);
        });
        page.on('response', r => { if (r.status() >= 500) resourceErrors.push(`HTTP ${r.status()} ${r.url()}`); });
        // A route may carry a query string (`/panel-fixture?view=console`), and `?` is not a legal
        // character in an artifact path: the captures were written and the upload then failed
        // (19 December 2026). The slug keeps letters, digits, dot, dash and underscore only.
        const slug = route === '/' ? 'home' : route.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
        const name = `${slug}-${viewport.name}-${lang}-${theme}`;
        try {
          // `networkidle` never settles on a screen that polls (the member console and the member
          // app both keep a request in flight), so the capture waited 60s and failed on every
          // viewport (18 December 2026). Load, then a short settle, is what a person sees.
          const target = captureUrl(route, lang, theme);
          const response = await page.goto(target.href, {waitUntil: 'domcontentloaded', timeout: 60_000});
          if (response && response.status() >= 400) throw new Error(`HTTP ${response.status()}`);
          await page.waitForLoadState('load', {timeout: 30_000}).catch(() => {});
          await page.waitForTimeout(1500);
          // Visit each public section so lazy media and in-view reveals paint before the full-page capture.
          if (localizedPaths.some(paths => paths.includes(target.pathname))) {
            const height = await page.evaluate(() => document.documentElement.scrollHeight);
            const step = Math.floor(viewport.height * .75);
            for (let y = step; y < height; y += step) {
              await page.evaluate(top => window.scrollTo({top, behavior: 'instant'}), y);
              await page.waitForTimeout(100);
            }
            await page.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}));
            await page.waitForTimeout(900);
            await page.evaluate(() => Promise.race([
              Promise.all([...document.images].filter(img => img.currentSrc).map(img => img.decode().catch(() => {}))),
              new Promise(resolve => setTimeout(resolve, 2000)),
            ]));
          }
          const file = `${OUT}/${name}.png`;
          const buffer = await page.screenshot({path: file, fullPage: true});
          // Check the OS motion preference on a fresh load, without altering the captured normal view.
          if (localizedPaths.some(paths => paths.includes(target.pathname)) && await page.locator('[data-reveal]').count()) {
            await page.emulateMedia({reducedMotion: 'reduce'});
            await page.reload({waitUntil: 'domcontentloaded', timeout: 60_000});
            await page.waitForTimeout(1500);
            const inaccessible = await page.locator('[data-reveal]').evaluateAll(nodes => nodes.filter(node => {
              const style = getComputedStyle(node);
              return node.getClientRects().length && (Number(style.opacity) < .99 || style.transitionDuration.split(',').some(value => parseFloat(value) !== 0));
            }).length);
            if (inaccessible) throw new Error(`${inaccessible} reveal elements remain hidden or animated with reduced motion`);
            console.log(`reduced motion ok ${name}`);
          }
          if (['/faq', '/en/faq'].includes(target.pathname)) {
            const disclosure = page.locator('details > summary').first();
            if (await disclosure.count()) {
              await page.keyboard.press('Tab');
              await disclosure.focus();
              const focused = await disclosure.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none');
              if (!focused) throw new Error('FAQ disclosure has no visible keyboard focus');
              const before = await disclosure.evaluate(node => node.parentElement.open);
              await page.keyboard.press('Enter');
              if ((await disclosure.evaluate(node => node.parentElement.open)) === before) throw new Error('FAQ disclosure cannot be toggled with Enter');
              console.log(`FAQ keyboard ok ${name}`);
            }
          }
          count += 1;
          if (buffer.length < MIN_BYTES) throw new Error(`blank capture (${buffer.length} bytes)`);
          const text = (await page.evaluate(() => document.body?.innerText ?? '')).trim();
          if (text.length < 20) throw new Error('the page rendered no text');
          if (errors.length) throw new Error(`page errors: ${errors.slice(0, 3).join(' | ')}`);
          const serverError = resourceErrors.find(e => /HTTP 5[0-9][0-9]/.test(e));
          if (serverError) throw new Error(serverError);
          console.log(`ok ${name} [${target.pathname}${target.search}]${resourceErrors.length ? ` (${resourceErrors.length} gated resource, expected on a signed-out screen)` : ''}`);
        } catch (error) {
          failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
          console.log(`FAIL ${name}`);
        } finally {
          await context.close();
        }
      }
    }
  }
}

await writeFile(`${OUT}/report.txt`, failures.length ? failures.join('\n') : `all ${count} captures ok\n`);
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} capture(s) failed:\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`\n${count} captures written to ${OUT}`);


// Optional thumbnail contact sheets for reviewing CI captures without a downloaded zip.
// Only the local, signed-out Screens job and explicitly named public/synthetic routes qualify.
// The full-size screenshots remain the source of record; no live data or authenticated page is logged.
if (process.env.GITHUB_ACTIONS === 'true' && BASE === 'http://127.0.0.1:3000' && /^screens-preview:[ \t]*true[ \t]*$/m.test(process.env.PR_BODY ?? '')) {
  const {default: sharp} = await import('sharp');
  const reviewRoutes = new Map([['/', 'home'], ['/features', 'features'], ['/pricing', 'pricing'], ['/faq', 'faq'], ['/member', 'member'], ['/member-preview', 'member-preview'], ['/panel-fixture?view=console', 'panel-fixture-view-console']]);
  async function emitSheet(name, tiles, columns, tileWidth, tileHeight) {
    const width = columns * tileWidth;
    const height = Math.ceil(tiles.length / columns) * tileHeight;
    const raw = await sharp({create: {width, height, channels: 3, background: '#ffffff'}})
      .composite(tiles.map((input, i) => ({input, left: (i % columns) * tileWidth, top: Math.floor(i / columns) * tileHeight})))
      .jpeg({quality: 35}).toBuffer();
    const jpeg = raw.length <= 48000 ? raw : await sharp(raw).resize({width: Math.round(width * .8)}).jpeg({quality: 25}).toBuffer();
    const encoded = jpeg.toString('base64');
    for (let offset = 0; offset < encoded.length; offset += 4000) {
      console.log(`GYMEG_REVIEW ${name} ${offset / 4000} ${encoded.slice(offset, offset + 4000)}`);
    }
    console.log(`GYMEG_REVIEW_END ${name} ${Math.ceil(encoded.length / 4000)}`);
  }
  for (const [route, slug] of reviewRoutes) {
    if (!ROUTES.includes(route)) continue;
    for (const vp of VIEWPORTS) {
      const tileWidth = vp.width === 390 ? 300 : 480;
      const tileHeight = Math.round(vp.height * tileWidth / vp.width);
      const tiles = [];
      for (const lang of LANGS) for (const theme of THEMES) {
        const file = `${OUT}/${slug}-${vp.name}-${lang}-${theme}.png`;
        const meta = await sharp(file).metadata();
        tiles.push(await sharp(file).extract({left: 0, top: 0, width: Math.min(vp.width, meta.width), height: Math.min(vp.height, meta.height)})
          .resize({width: tileWidth, height: tileHeight, fit: 'contain', background: '#ffffff'}).png().toBuffer());
      }
      // Reading order: Arabic light/dark in the top row, English light/dark in the bottom row.
      await emitSheet(`${slug}-${vp.name}-viewport`, tiles, 2, tileWidth, tileHeight);
      // A page-length view complements the cropped first screen on the main marketing pages.
      if (['home', 'features', 'pricing', 'faq'].includes(slug)) {
        const overviewWidth = vp.width === 390 ? 260 : 400;
        const overviewHeight = 1500;
        const pages = await Promise.all(THEMES.map(theme => sharp(`${OUT}/${slug}-${vp.name}-ar-${theme}.png`)
          .resize({width: overviewWidth, height: overviewHeight, fit: 'contain', background: '#ffffff', position: 'north'}).png().toBuffer()));
        await emitSheet(`${slug}-${vp.name}-full-ar`, pages, 2, overviewWidth, overviewHeight);
      }
    }
  }
}
