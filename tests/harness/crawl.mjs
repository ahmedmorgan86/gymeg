// The always-on crawl: it walks the user-facing pages that exist today and fails on the
// things that actually broke for the owner this week, rather than on a unit it happens to
// cover. Every page, at both widths, is checked for console errors, unhandled rejections,
// failed requests, horizontal scrolling, content clipped by the viewport edge, and axe
// violations, and is screenshotted for the record. One run writes one report.
//
//   node tests/harness/crawl.mjs            # the live site, read only, signs in nowhere
//   CRAWL_BASE_URL=http://127.0.0.1:3000 node tests/harness/crawl.mjs
//   CRAWL_PAGES=/,/sign-in node tests/harness/crawl.mjs   # the cheap smoke set
//
// It never writes to the site: no forms, no sign-up, no booking, no payment, no OTP.
import {mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {chromium} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const base = (process.env.CRAWL_BASE_URL || 'https://gymeg.com').replace(/\/$/, '');
const outDir = process.env.CRAWL_OUT_DIR || 'test-results/crawl';
const only = process.env.CRAWL_PAGES ? process.env.CRAWL_PAGES.split(',').map((s) => s.trim()).filter(Boolean) : null;

// The pages that exist for people who are not signed in, plus the surfaces that were
// reported broken by hand: the sign-in screen (its account menu, and the page scrolling),
// the public site at both widths.
const PAGES = [
  {path: '/', name: 'home'},
  // The sign-in screen has to fit one viewport at both widths: it is the first screen a new
  // club owner sees, and a login page that scrolls hides the button under the fold.
  {path: '/sign-in', name: 'sign-in', fitsViewport: true},
  {path: '/en/about', name: 'about-en'},
  {path: '/demo', name: 'demo'},
  {path: '/demo?lang=en', name: 'demo-en'},
  {path: '/terms', name: 'terms'},
  {path: '/privacy', name: 'privacy'},
  {path: '/downloads', name: 'downloads'},
];

// Negative control, off unless a workflow dispatch asks for it: CRAWL_INJECT_FAILURE=true adds
// one page this app does not serve, so the crawler records a real 404 and the pass exits 1.
// That makes the deploy gate's reaction to a red crawl measurable on purpose instead of waited
// for. The failure is the crawler's own finding, not a step told to exit non-zero.
if (process.env.CRAWL_INJECT_FAILURE === 'true') {
  PAGES.push({path: '/__crawl-negative-control', name: 'negative-control'});
}

const VIEWPORTS = [
  {name: 'mobile-390', width: 390, height: 844, isMobile: true},
  {name: 'desktop-1280', width: 1280, height: 800, isMobile: false},
];

rmSync(outDir, {recursive: true, force: true});
mkdirSync(outDir, {recursive: true});

const browser = await chromium.launch(process.env.E2E_CHANNEL ? {channel: process.env.E2E_CHANNEL} : {});
const results = [];
const startedAt = Date.now();

for (const viewport of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: {width: viewport.width, height: viewport.height},
    isMobile: viewport.isMobile,
    hasTouch: viewport.isMobile,
    reducedMotion: 'reduce',
  });
  for (const spec of PAGES) {
    // The negative control runs even when a page filter is set: a proof run must not be able to
    // pass by filtering the failing page out.
    if (only && !only.includes(spec.path) && spec.name !== 'negative-control') continue;
    const page = await context.newPage();
    // The Android and iOS shells answer the /__gymeg/ bridge paths inside their webview;
    // in a browser those paths are a deliberate 404, and the browser logs it as a console
    // error as well. Counting them failed the sign-in page on every run for a request the
    // page is supposed to make.
    const SHELL_BRIDGE = /\/__gymeg\//;
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (SHELL_BRIDGE.test(m.location()?.url || '')) return;
      consoleErrors.push(m.text().slice(0, 400));
    });
    page.on('pageerror', (e) => pageErrors.push(String(e.message || e).slice(0, 400)));
    // Next.js prefetches every link it can see and aborts most of them on purpose. Those
    // are not failures, and counting them would bury the real ones.
    const noise = (url, text) => SHELL_BRIDGE.test(url || '') || /[?&]_rsc=/.test(url) || (/ERR_ABORTED/.test(text || '') && /[?&]_rsc=/.test(url));
    page.on('requestfailed', (r) => {
      const text = r.failure()?.errorText || '';
      if (noise(r.url(), text)) return;
      failedRequests.push(`${r.method()} ${r.url().slice(0, 200)} ${text}`.trim());
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && !noise(r.url(), '')) failedRequests.push(`${r.request().method()} ${r.url().slice(0, 200)} -> ${r.status()}`);
    });

    const url = `${base}${spec.path}`;
    let loadError = '';
    try {
      await page.goto(url, {waitUntil: 'load', timeout: 45_000});
      await page.waitForTimeout(1200);
    } catch (error) {
      loadError = String(error.message || error).slice(0, 400);
    }

    // Horizontal scroll: the page must not scroll sideways at either width. Every element
    // that sticks out past the viewport edge is named, so the report points at a culprit.
    const layout = await page.evaluate(() => {
      const vw = window.innerWidth;
      const doc = document.documentElement;
      const scrolls = doc.scrollWidth > doc.clientWidth + 1;
      const offenders = [];
      // Culprits are only worth naming when the page really scrolls sideways. A decorative
      // glow at -24px inside an overflow-hidden hero, or a carousel slide parked off screen,
      // sticks out of the viewport without ever moving the page.
      if (scrolls) {
        for (const el of document.querySelectorAll('body *')) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
          if (style.position === 'fixed') continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (r.right > vw + 1 || r.left < -1) {
            const label = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}` : ''}`;
            offenders.push(`${label} [${Math.round(r.left)}..${Math.round(r.right)}] of ${vw}`);
          }
          if (offenders.length >= 6) break;
        }
      }
      return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        offenders,
      };
    });

    let axeViolations = [];
    try {
      const axe = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa']).analyze();
      axeViolations = axe.violations
        .filter((v) => v.impact === 'critical' || v.impact === 'serious')
        .map((v) => ({id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help}));
    } catch (error) {
      axeViolations = [{id: 'axe-failed', impact: 'serious', nodes: 1, help: String(error.message || error).slice(0, 200)}];
    }

    const shot = `${outDir}/${spec.name}-${viewport.name}.png`;
    try {
      await page.screenshot({path: shot, fullPage: false});
    } catch {
      /* a screenshot failure is reported by the missing file, not by throwing here */
    }

    const horizontalScroll = layout.scrollWidth > layout.clientWidth + 1;
    const vertical = await page.evaluate(() => ({scrollHeight: document.documentElement.scrollHeight, innerHeight: window.innerHeight}));
    const problems = [];
    if (loadError) problems.push(`page did not load: ${loadError}`);
    if (consoleErrors.length) problems.push(`${consoleErrors.length} console error(s)`);
    if (pageErrors.length) problems.push(`${pageErrors.length} unhandled rejection(s)`);
    if (failedRequests.length) problems.push(`${failedRequests.length} failed request(s)`);
    if (horizontalScroll) problems.push(`page scrolls horizontally (${layout.scrollWidth} > ${layout.clientWidth})`);
    if (spec.fitsViewport && vertical.scrollHeight > vertical.innerHeight + 1) {
      problems.push(`page scrolls vertically (${vertical.scrollHeight} > ${vertical.innerHeight}): it should fit one screen`);
    }
    // axe: critical violations fail the run, serious ones are carried in the report. A
    // contrast problem on a marketing page is worth seeing every run without turning the
    // whole crawl red for it.
    const criticalAxe = axeViolations.filter((v) => v.impact === 'critical');
    if (criticalAxe.length) problems.push(`${criticalAxe.length} critical axe violation(s)`);

    results.push({
      page: spec.name,
      path: spec.path,
      viewport: viewport.name,
      url,
      ok: problems.length === 0,
      problems,
      consoleErrors,
      pageErrors,
      failedRequests: [...new Set(failedRequests)].slice(0, 12),
      horizontalScroll,
      scrollHeight: vertical.scrollHeight,
      viewportHeight: vertical.innerHeight,
      scrollWidth: layout.scrollWidth,
      clientWidth: layout.clientWidth,
      offenders: layout.offenders,
      axeViolations,
      screenshot: shot,
    });
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${spec.name} ${viewport.name}${problems.length ? ` — ${problems.join('; ')}` : ''}`);
    await page.close();
  }
  await context.close();
}
await browser.close();

const seconds = Math.round((Date.now() - startedAt) / 1000);
const failed = results.filter((r) => !r.ok);
const report = {
  base,
  startedAt: new Date(startedAt).toISOString(),
  seconds,
  pages: results.length,
  failed: failed.length,
  results,
};
writeFileSync(`${outDir}/crawl.json`, JSON.stringify(report, null, 2));

const lines = [
  `# Crawl report — ${base}`,
  '',
  `${results.length} page/viewport pairs in ${seconds}s. ${failed.length ? `${failed.length} failing.` : 'All clean.'}`,
  '',
  '| page | viewport | result | detail | screenshot |',
  '| --- | --- | --- | --- | --- |',
  ...results.map((r) => `| ${r.page} (${r.path}) | ${r.viewport} | ${r.ok ? 'ok' : 'FAIL'} | ${r.problems.join('; ') || '—'} | ${r.screenshot.split('/').pop()} |`),
  '',
  '## Accessibility notes (serious, carried not failed)',
  '',
  ...results.filter((r) => r.axeViolations.length).map((r) => `- ${r.page} ${r.viewport}: ${r.axeViolations.map((v) => `${v.id} (${v.nodes} nodes)`).join(', ')}`),
];
writeFileSync(`${outDir}/report.md`, lines.join('\n'));

console.log(`\n${results.length - failed.length}/${results.length} clean in ${seconds}s → ${outDir}/report.md`);
process.exit(failed.length ? 1 : 0);
