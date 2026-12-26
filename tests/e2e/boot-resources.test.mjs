// What actually takes the time between the first paint and load. Diagnostic only: it prints, it does
// not judge.
//
//   GYMEG_BASE_URL=https://gymeg.com GYMEG_SESSION_COOKIE='gymos_session=...' \
//   node --test tests/e2e/boot-resources.test.mjs
//
// The deploy box measured load=30,139ms on e599cb35 while the biggest script was 66KB, so the 30s is
// not the workspace bundle. This lists where it goes instead of guessing: request count, bytes and
// duration grouped by initiator type, the ten slowest requests, and the gap between FCP and load.
//
// Same throttling as boot-timing (Slow 3G, 4x CPU) so the numbers are comparable, and the same runner
// note applies: a plain headless runner gets a Cloudflare challenge, so this sets a real mobile user
// agent and --disable-blink-features=AutomationControlled.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const COOKIE = process.env.GYMEG_SESSION_COOKIE ?? '';
const PATH = process.env.GYMEG_BOOT_PATH ?? '/?workspace=1';
const NETWORK = {offline: false, downloadThroughput: Math.round((400 * 1024) / 8), uploadThroughput: Math.round((400 * 1024) / 8), latency: 400};
const CPU_SLOWDOWN = 4;

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

// A run without a session is not a failure: the file only measures, and the workspace answers
// /sign-in instead of the console, so the numbers would be about the wrong page.
const skip = !chromium ? 'playwright is not installed here' : !COOKIE ? 'no GYMEG_SESSION_COOKIE to measure with' : false;

test('where the load time goes', {skip}, async () => {

  const browser = await chromium.launch({args: ['--disable-blink-features=AutomationControlled']});
  let report;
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
    await tab.goto(BASE + PATH, {waitUntil: 'load', timeout: 240000});

    report = await tab.evaluate(() => {
      const paint = performance.getEntriesByType('paint');
      const fcp = paint.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null;
      const nav = performance.getEntriesByType('navigation')[0];
      const resources = performance.getEntriesByType('resource');
      const byType = {};
      for (const entry of resources) {
        const key = entry.initiatorType || 'other';
        byType[key] ??= {count: 0, kb: 0, slowestMs: 0};
        byType[key].count += 1;
        byType[key].kb += Math.round((entry.transferSize || 0) / 1024);
        byType[key].slowestMs = Math.max(byType[key].slowestMs, Math.round(entry.duration));
      }
      const slowest = [...resources]
        .sort((a, b) => b.duration - a.duration)
        .slice(0, 10)
        .map((entry) => ({name: entry.name.replace(location.origin, '').slice(0, 70), type: entry.initiatorType, ms: Math.round(entry.duration), kb: Math.round((entry.transferSize || 0) / 1024), start: Math.round(entry.startTime)}));
      return {
        fcp: fcp === null ? null : Math.round(fcp),
        domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        load: nav ? Math.round(nav.loadEventEnd) : null,
        requestCount: resources.length,
        totalKb: resources.reduce((sum, entry) => sum + Math.round((entry.transferSize || 0) / 1024), 0),
        byType,
        slowest,
        mains: document.querySelectorAll('main').length,
      };
    });
  } finally {
    await browser.close();
  }

  console.log(`RESOURCES: fcp=${report.fcp ?? 'none'} dom-content-loaded=${report.domContentLoaded} load=${report.load} requests=${report.requestCount} total=${report.totalKb}KB mains=${report.mains}`);
  for (const [type, stats] of Object.entries(report.byType).sort((a, b) => b[1].slowestMs - a[1].slowestMs)) {
    console.log(`RESOURCES:   ${type.padEnd(12)} count=${String(stats.count).padStart(3)} kb=${String(stats.kb).padStart(5)} slowest=${stats.slowestMs}ms`);
  }
  for (const entry of report.slowest) {
    console.log(`RESOURCES:   slowest ${String(entry.ms).padStart(6)}ms  start=${String(entry.start).padStart(6)}ms  ${String(entry.kb).padStart(4)}KB  ${entry.type.padEnd(10)} ${entry.name}`);
  }
  assert.ok(report.load !== null, 'the page never fired a load event');
});
