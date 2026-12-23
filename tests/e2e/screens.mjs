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
const ROUTES = (process.env.SCREENS_ROUTES ?? '/,/pricing,/sign-in,/member-preview')
  .split(',').map(r => r.trim()).filter(Boolean);
const VIEWPORTS = [{width: 390, height: 844, name: '390'}, {width: 1280, height: 900, name: '1280'}];
const LANGS = ['ar', 'en'];
const THEMES = ['light', 'dark'];
const MIN_BYTES = 8_000;

await mkdir(OUT, {recursive: true});
const browser = await chromium.launch({channel: 'chrome'});
const failures = [];
const captures = [];
let count = 0;

for (const route of ROUTES) {
  for (const viewport of VIEWPORTS) {
    for (const lang of LANGS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({viewport: {width: viewport.width, height: viewport.height}});
        // Every key the app reads for a theme, not one of them. The public site reads
        // `gymos.public-theme`, the member app reads `gymos.member-theme` and the console reads
        // `gymos.app-theme`; setting only the first one left the light and dark captures of the
        // signed-in screens byte-identical, so the gate believed it had looked at two themes when
        // it had looked at one (22 December 2026).
        await context.addInitScript(([l, t]) => {
          localStorage.setItem('gymos.language', l);
          localStorage.setItem('gymos.public-theme', t);
          localStorage.setItem('gymos.member-theme', t);
          localStorage.setItem('gymos.app-theme', t);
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
          const response = await page.goto(BASE + route, {waitUntil: 'domcontentloaded', timeout: 60_000});
          if (response && response.status() >= 400) throw new Error(`HTTP ${response.status()}`);
          await page.waitForLoadState('load', {timeout: 30_000}).catch(() => {});
          await page.waitForTimeout(1500);
          const file = `${OUT}/${name}.png`;
          const buffer = await page.screenshot({path: file, fullPage: true});
          // The member app is a fixed-height shell: `min-height:100dvh` with its own scroll
          // container, so a 390x844 capture ends at the fold and `fullPage` cannot reach past it.
          // The panel's lower sections - the terms list and the cancel box - were never in the
          // artifact, which is why "the terms are listed" had no picture behind it. Scroll the
          // shell's own scroller to the bottom and keep a second capture for the panel route.
          if (route === '/member-preview') {
            await page.evaluate(() => {
              const scrollers = Array.from(document.querySelectorAll('*')).filter(el => el.scrollHeight > el.clientHeight + 40);
              const deepest = scrollers.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
              if (deepest) deepest.scrollTop = deepest.scrollHeight;
              else window.scrollTo(0, document.body.scrollHeight);
            });
            await page.waitForTimeout(700);
            await page.screenshot({path: `${OUT}/${name}-scrolled.png`, fullPage: true});
          }
          count += 1;
          if (buffer.length < MIN_BYTES) throw new Error(`blank capture (${buffer.length} bytes)`);
          const text = (await page.evaluate(() => document.body?.innerText ?? '')).trim();
          // What the page actually painted, not what it was asked for. Two captures that claim
          // different themes and come back the same colour are one capture, and the run says so.
          const painted = await page.evaluate(() => ({
            background: getComputedStyle(document.body).backgroundColor,
            attribute: document.documentElement.dataset.theme ?? null,
          }));
          captures.push({name, route, viewport: viewport.name, lang, theme, ...painted, bytes: buffer.length});
          if (text.length < 20) throw new Error('the page rendered no text');
          if (errors.length) throw new Error(`page errors: ${errors.slice(0, 3).join(' | ')}`);
          const serverError = resourceErrors.find(e => /HTTP 5\d\d/.test(e));
          if (serverError) throw new Error(serverError);
          console.log(`ok ${name}${resourceErrors.length ? ` (${resourceErrors.length} gated resource, expected on a signed-out screen)` : ''}`);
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

// The theme check: for each route, viewport and language, light and dark must have painted
// different backgrounds. Identical colours mean the theme never applied, whatever the file is
// called.
const byGroup = new Map();
for (const c of captures) {
  const key = `${c.route}|${c.viewport}|${c.lang}`;
  if (!byGroup.has(key)) byGroup.set(key, {});
  byGroup.get(key)[c.theme] = c;
}
for (const [key, pair] of byGroup) {
  if (!pair.light || !pair.dark) continue;
  if (pair.light.background === pair.dark.background) {
    failures.push(`${key}: light and dark painted the same background (${pair.light.background}) - the theme never applied`);
  }
}

const lines = captures.map(c =>
  `${c.name}\t${c.route}\t${c.viewport}\t${c.lang}\t${c.theme}\tbg ${c.background}\tdata-theme ${c.attribute ?? '-'}\t${c.bytes} bytes`);
const previewNote = captures.some(c => c.route.includes('preview'))
  ? ['', 'Note: /member-preview is captured with fixture data, not a signed-in member. A capture of that route is the member app rendered by the app, and it is named here as a fixture capture.']
  : [];
await writeFile(`${OUT}/report.txt`, [
  `${count} captures`,
  '',
  'route\tviewport\tlang\ttheme\tbackground\tdata-theme\tbytes',
  ...lines,
  ...previewNote,
  '',
  failures.length ? `FAILURES:\n${failures.join('\n')}` : 'all captures ok, and every light/dark pair painted a different background',
].join('\n'));
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} capture(s) failed:\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`\n${count} captures written to ${OUT}`);
