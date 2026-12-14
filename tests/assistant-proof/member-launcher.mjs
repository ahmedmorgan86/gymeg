// Proof that the member app's assistant launcher never covers content.
//
//   node tests/assistant-proof/member-launcher.mjs [--out /downloads/member-launcher]
//
// It bundles the REAL member app against a synthetic signed-in member (the harness
// fixture), opens the home screen at 390 and 1280 in Arabic and English, and measures
// the launcher's rectangle against every element that carries text in the member's
// content — including the CURRENT TERM card's "Days left" value. Any intersection is a
// failure, with a screenshot of the state.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.PROOF_ROOT ? path.resolve(process.env.PROOF_ROOT) : path.resolve(here, '../..');
const harnessRequire = createRequire(path.join('/workspace/repo/tests/harness/package.json'));
const {build} = harnessRequire('esbuild');
const {chromium} = harnessRequire('playwright-core');

const outIndex = process.argv.indexOf('--out');
const outDir = outIndex > 0 ? process.argv[outIndex + 1] : '/downloads/member-launcher';
mkdirSync(outDir, {recursive: true});

const result = await build({
  entryPoints: [path.join(root, 'tests/harness/entries/member.tsx')],
  absWorkingDir: root,
  bundle: true,
  write: false,
  outdir: '/tmp/gymeg-member-proof',
  format: 'iife',
  target: 'chrome120',
  jsx: 'automatic',
  minify: false,
  loader: {'.tsx': 'tsx', '.ts': 'ts', '.css': 'css', '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json'},
  define: {'process.env.NODE_ENV': '"development"'},
  alias: {
    'next/image': path.join(root, 'tests/browser-img-stub.tsx'),
    'next/link': path.join(here, 'shims/next-link-shim.cjs'),
    qrcode: path.join(here, 'shims/qrcode-shim.cjs'),
    'radix-ui': path.join(here, 'shims/radix-shim.cjs'),
    jsbarcode: path.join(here, 'shims/jsbarcode-shim.cjs'),
  },
  logLevel: 'error',
});
const js = result.outputFiles.filter((f) => f.path.endsWith('.js')).map((f) => f.text).join('\n');
const css = ['app/globals.css', 'app/member/member-design.css'].map((f) => readFileSync(path.join(root, f), 'utf8')).join('\n');

const publicDir = path.join(root, 'public');
const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>@font-face{font-family:Cairo;src:url('/fonts/cairo-0.ttf') format('truetype');font-weight:400}</style><style>${css}</style>
<script>window.process={env:{}};</script>
<body><div id="r"></div><script src="/app.js"></script></body></html>`;
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url.startsWith('/umd/')) {
    res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
    return res.end(readFileSync(path.join('/workspace/proofshim', path.basename(url))));
  }
  if (url === '/app.js') { res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'}); return res.end(js); }
  if (url !== '/') {
    const file = path.join(publicDir, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
    try { return res.writeHead(200).end(readFileSync(file)); } catch { res.writeHead(404); return res.end('not found'); }
  }
  res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const cells = [];
for (const width of [390, 1280]) {
  for (const lang of ['ar', 'en']) {
    const context = await browser.newContext({viewport: {width, height: width === 390 ? 844 : 900}, locale: lang === 'ar' ? 'ar-EG' : 'en-GB', reducedMotion: 'reduce'});
    const page = await context.newPage();
    page.on('pageerror', (e) => console.log(`  pageerror ${width}/${lang}: ${String(e.stack || e).split('\n').slice(0, 6).join(' || ')}`));
    page.on('console', (m) => { if (m.type() === 'error') console.log(`  console ${width}/${lang}: ${m.text().slice(0, 160)}`); });
    await page.addInitScript((l) => localStorage.setItem('gymos.language', l), lang);
    await page.goto(`${base}?lang=${lang}`);
    await page.waitForSelector('.member-term-card', {timeout: 20000});
    await page.waitForTimeout(400);
    const measured = await page.evaluate(() => {
      const launcher = document.querySelector('.member-assistant-pill');
      if (!launcher) return {error: 'no launcher'};
      const rect = launcher.getBoundingClientRect();
      const scroll = document.querySelector('.member-app-scroll');
      const view = scroll ? scroll.getBoundingClientRect() : {top: 0, bottom: innerHeight, left: 0, right: innerWidth};
      // What the member can actually see of an element: its box clipped by the scroll viewport.
      const visible = (r) => {
        const top = Math.max(r.top, view.top), bottom = Math.min(r.bottom, view.bottom);
        const left = Math.max(r.left, view.left), right = Math.min(r.right, view.right);
        return bottom > top && right > left ? {top, bottom, left, right} : null;
      };
      const overlap = (a, b) => {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return w > 0 && h > 0 ? Math.round(w) * Math.round(h) : 0;
      };
      const text = [...scroll.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim().length > 1));
      const hits = text
        .map((el) => {
          const vis = visible(el.getBoundingClientRect());
          return {text: (el.textContent || '').trim().slice(0, 40), area: vis ? overlap(rect, vis) : 0};
        })
        .filter((x) => x.area > 0);
      // Nothing but the launcher may be the topmost element at any point of its own box.
      const points = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9], [0.5, 0.05], [0.5, 0.95]];
      const covered = points.filter(([fx, fy]) => {
        const el = document.elementFromPoint(rect.left + rect.width * fx, rect.top + rect.height * fy);
        return !el || !launcher.contains(el);
      });
      const term = document.querySelector('.member-term-card');
      const termVis = term ? visible(term.getBoundingClientRect()) : null;
      const daysLeft = [...(term ? term.querySelectorAll('b') : [])][0];
      const daysVis = daysLeft ? visible(daysLeft.getBoundingClientRect()) : null;
      return {
        launcher: {x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height)},
        hits,
        coveredPoints: covered.length,
        termCard: termVis ? {top: Math.round(termVis.top), bottom: Math.round(termVis.bottom), overlapArea: overlap(rect, termVis)} : null,
        daysLeft: daysVis ? {text: (daysLeft.textContent || '').trim(), overlapArea: overlap(rect, daysVis)} : {text: daysLeft ? (daysLeft.textContent || '').trim() : null, visible: false},
        scrollBottom: Math.round(view.bottom),
      };
    });
    const file = path.join(outDir, `member-${width}-${lang}.png`);
    await page.screenshot({path: file});
    // The panel, opened, must also be usable at both widths.
    await page.getByRole('button', {name: lang === 'ar' ? 'افتح مساعد GymEG' : 'Open the GymEG assistant'}).click();
    await page.waitForTimeout(250);
    await page.screenshot({path: path.join(outDir, `member-${width}-${lang}-open.png`)});
    const panel = await page.evaluate(() => {
      const node = document.querySelector('.member-assistant-panel');
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return {x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), insideViewport: r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.left >= 0 && r.right <= window.innerWidth + 1};
    });
    // Closing must put the pill back in its band, with the panel gone and nothing moved.
    await page.getByRole('button', {name: lang === 'ar' ? 'إغلاق' : 'Close'}).click();
    await page.waitForTimeout(200);
    const closed = await page.evaluate(() => {
      const pill = document.querySelector('.member-assistant-pill');
      const panel = document.querySelector('.member-assistant-panel');
      const dock = document.querySelector('.member-assistant');
      if (!pill) return {error: 'pill did not come back'};
      const r = pill.getBoundingClientRect();
      const scroll = document.querySelector('.member-app-scroll');
      const nav = document.querySelector('.member-bottom-nav');
      const navTop = nav ? nav.getBoundingClientRect().top : innerHeight;
      const scrollBottom = scroll ? scroll.getBoundingClientRect().bottom : 0;
      return {
        panelGone: !panel,
        // The pill sits in the band the layout reserves between the content and the navigation.
        docked: r.top >= scrollBottom - 2 && r.bottom <= navTop + 1,
        inFlow: getComputedStyle(dock).position === 'static',
        rect: {x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)},
      };
    });
    await page.screenshot({path: path.join(outDir, `member-${width}-${lang}-closed.png`)});
    cells.push({width, lang, ...measured, panel, closed, file});
    console.log(`${width} ${lang}: closed ${JSON.stringify(closed)}`);
    console.log(`${width} ${lang}: launcher ${JSON.stringify(measured.launcher ?? measured.error)} text-hits ${JSON.stringify(measured.hits)} covered-points ${measured.coveredPoints} term ${JSON.stringify(measured.termCard)} daysLeft ${JSON.stringify(measured.daysLeft)}`);
    await context.close();
  }
}
await browser.close();
await new Promise((r) => server.close(r));
writeFileSync(path.join(outDir, 'measurements.json'), JSON.stringify(cells, null, 2));
const bad = cells.filter((c) => !c.closed?.panelGone || !c.closed?.docked || !c.closed?.inFlow || (c.hits?.length ?? 1) > 0 || (c.coveredPoints ?? 1) > 0 || (c.termCard?.overlapArea ?? 0) > 0 || (c.daysLeft?.overlapArea ?? 0) > 0 || !c.panel?.insideViewport);
console.log(`\n${cells.length} cells, ${bad.length} with the launcher over content or a panel outside the viewport`);
if (bad.length) process.exitCode = 1;
