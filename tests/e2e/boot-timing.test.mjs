// Boot timing on a phone-class connection: when the first <main> exists, and when the first pixel
// lands. Run it before and after a change, on the same runner, and compare the same four numbers.
//
//   GYMEG_BASE_URL=https://gymeg.com GYMEG_SESSION_COOKIE='gymos_session=...' \
//   node --test tests/e2e/boot-timing.test.mjs
//
// Why these two numbers: on 25 December the workspace shipped one 1.34 MB chunk (97.8% of it
// app/workspace.tsx) and the element that paints first is the splash, which was a <div>. The only
// <main> in the app renders after the boot packet arrives, so the document had no main landmark
// until the bundle had downloaded, parsed and run: 34.7-38s on Slow 3G with a 4x CPU slowdown.
//
// The raw-HTML read is the half a browser cannot tell you: it says whether the landmark is in the
// bytes the server sent, before any script runs. The browser half is the number a person feels.
//
// Without a session cookie the workspace redirects to /sign-in and the test says NOT MEASURED with
// that reason instead of measuring the wrong screen.
//
// A plain headless runner gets a Cloudflare challenge instead of the page, and every number below is
// then about the challenge. The deploy box measured that on 25 December: it needs a real mobile user
// agent and --disable-blink-features=AutomationControlled, which this file sets.
//
// Baseline from a real browser session on e599cb35, before the splash became <main>: FCP 3,035ms,
// first <main> never, load 30,139ms, biggest script 66KB. The load figure is not the workspace
// chunk — the biggest script was 66KB — so the 30s comes from somewhere else and has to be measured.
//
// The first version of this file read <main> straight out of the HTML and reported yes on a page
// whose DOM had no main at all: the bytes it matched were inside an inline script's comment. Script
// bodies are stripped before the match now, and the DOM is the number that decides.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const COOKIE = process.env.GYMEG_SESSION_COOKIE ?? '';
const PATH = process.env.GYMEG_BOOT_PATH ?? '/?workspace=1';
// Slow 3G as Chrome's own preset defines it, and the 4x CPU slowdown the numbers were taken with.
const NETWORK = {offline: false, downloadThroughput: Math.round((400 * 1024) / 8), uploadThroughput: Math.round((400 * 1024) / 8), latency: 400};
const CPU_SLOWDOWN = 4;

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

// A run without a session is not a failure: this file only measures, and /sign-in would be measured
// instead of the console.
const skip = !chromium ? 'playwright is not installed here' : !COOKIE ? 'no GYMEG_SESSION_COOKIE to measure with' : false;

// Runs before any page script: nothing on the page has to cooperate for the first <main> to be
// timestamped, and a polling fallback covers a document that is not yet parsed when this runs.
const MARK_BOOT = () => {
  window.__boot = {mainAt: null, startAt: performance.now()};
  const mark = () => {
    if (window.__boot.mainAt === null && document.querySelector('main')) window.__boot.mainAt = performance.now();
    return window.__boot.mainAt !== null;
  };
  const timer = setInterval(() => {if (mark()) clearInterval(timer);}, 10);
  new MutationObserver(mark).observe(document.documentElement || document, {childList: true, subtree: true});
  document.addEventListener('DOMContentLoaded', mark);
  window.addEventListener('load', mark);
};

test('the workspace has a main landmark in the server HTML and paints it early', {skip}, async () => {

  // 1. The bytes the server sent, with no script involved.
  const raw = await fetch(BASE + PATH, {headers: {cookie: COOKIE, 'cache-control': 'no-cache'}, redirect: 'manual'});
  const html = await raw.text();
  const landedOnSignIn = /\/sign-in/.test(raw.headers.get('location') ?? '');
  if (landedOnSignIn) {
    console.log(`NOT MEASURED: ${BASE}${PATH} redirected to /sign-in with the supplied cookie, so the workspace was not measured`);
    return;
  }
  // A comment inside an inline script mentioned <main> twice, so matching the raw bytes reported yes
  // for a page with no main in the DOM. Script bodies are not markup and come out first.
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const mainInHtml = /<main[\s>]/i.test(markup);

  // 2. The same screen in a browser on a throttled link and a slowed CPU.
  const browser = await chromium.launch({args: ['--disable-blink-features=AutomationControlled']});
  let browserNumbers;
  try {
    const context = await browser.newContext({
      viewport: {width: 390, height: 844},
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      locale: 'ar-EG',
    });
    const cookies = COOKIE.split(';').map((pair) => {
      const [name, ...rest] = pair.trim().split('=');
      return {name, value: rest.join('='), domain: new URL(BASE).hostname, path: '/'};
    }).filter((c) => c.name && c.value);
    if (cookies.length) await context.addCookies(cookies);
    const tab = await context.newPage();
    const client = await context.newCDPSession(tab);
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', NETWORK);
    await client.send('Emulation.setCPUThrottlingRate', {rate: CPU_SLOWDOWN});
    await tab.addInitScript(MARK_BOOT);
    const started = Date.now();
    await tab.goto(BASE + PATH, {waitUntil: 'load', timeout: 240000});
    const boot = await tab.evaluate(() => {
      const paint = performance.getEntriesByType('paint').find((entry) => entry.name === 'first-contentful-paint');
      const scripts = performance.getEntriesByType('resource').filter((entry) => entry.initiatorType === 'script');
      const biggest = scripts.sort((a, b) => b.transferSize - a.transferSize)[0];
      return {
        mains: document.querySelectorAll('main').length,
        mainAt: window.__boot?.mainAt ?? null,
        fcp: paint ? Math.round(paint.startTime) : null,
        biggestScript: biggest ? {name: biggest.name.split('/').pop(), kb: Math.round(biggest.transferSize / 1024)} : null,
        path: location.pathname,
      };
    });
    browserNumbers = {...boot, wallMs: Date.now() - started};
  } finally {
    await browser.close();
  }

  const report = [
    `path=${PATH}`,
    `main-in-html=${mainInHtml ? 'yes' : 'no'}`,
    `mains-in-dom=${browserNumbers.mains}`,
    `first-main-ms=${browserNumbers.mainAt === null ? 'never' : Math.round(browserNumbers.mainAt)}`,
    `fcp-ms=${browserNumbers.fcp ?? 'none'}`,
    `biggest-script=${browserNumbers.biggestScript ? `${browserNumbers.biggestScript.name} ${browserNumbers.biggestScript.kb}KB` : 'none'}`,
    `load-ms=${browserNumbers.wallMs}`,
  ].join(' ');
  console.log(`BOOT: ${report}`);

  // The DOM decides; main-in-html is the supporting half and only counts after scripts are stripped.
  assert.ok(
    browserNumbers.mains > 0,
    `the page has no <main> in the DOM, so the landmark only appears once the workspace bundle has downloaded and run — ${report}`,
  );
  assert.ok(
    mainInHtml,
    `the server HTML for ${PATH} has no <main> outside its scripts, so the landmark is not in the bytes the server sent — ${report}`,
  );
});
