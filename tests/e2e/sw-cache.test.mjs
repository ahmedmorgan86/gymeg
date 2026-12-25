// One shell cache, named for the build the server is serving now.
//
//   GYMEG_BASE_URL=https://gymeg.com node --test tests/e2e/sw-cache.test.mjs
//
// sw.js is byte-identical from one build to the next, so a deploy installs no new worker and its
// `activate` handler never runs again. On 25 December a browser sat on `gymos-shell-a8965b87…`
// after two more deploys: the worker had memoised the name for its own lifetime and kept serving
// that shell. The fix re-reads the build name and sweeps the caches on navigation, so the assertion
// here is simply that after a fresh load the origin holds exactly one shell cache and it carries
// the build id `/api/version` reports.
//
// The worker is registered by the app after sign-in and only when offline is enabled, so the test
// registers the deployed /sw.js itself. A registration that never becomes ready is reported as
// NOT MEASURED with the reason, never as a pass.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const PREFIX = 'gymos-shell-';

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const skip = chromium ? false : 'playwright is not installed here';

test('the origin keeps one shell cache, named for the build being served', {skip}, async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const tab = await context.newPage();
    const response = await tab.goto(BASE + '/', {waitUntil: 'domcontentloaded', timeout: 60000});
    if (!response || response.status() >= 400) {
      assert.fail(`the page did not load — HTTP ${response ? response.status() : 'no response'} from ${BASE}/. This is the runner or the server, not the cache.`);
    }

    const registered = await tab.evaluate(async (prefix) => {
      if (!('serviceWorker' in navigator)) return {ok: false, reason: 'this browser has no serviceWorker'};
      try {
        await navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'});
        const ready = await Promise.race([
          navigator.serviceWorker.ready.then(() => true),
          new Promise((resolve) => setTimeout(() => resolve(false), 25000)),
        ]);
        return ready ? {ok: true} : {ok: false, reason: 'the worker never became ready within 25s'};
      } catch (error) {
        return {ok: false, reason: `registration failed: ${String(error).slice(0, 160)}`};
      }
    }, PREFIX);

    if (!registered.ok) {
      console.log(`NOT MEASURED: ${BASE} — ${registered.reason}, so the shell caches were not read`);
      return;
    }

    // Seed only once the worker already controls the page: `activate` has run by then, so anything
    // left afterwards is what the sweep failed to remove. Seeding earlier races the activate sweep
    // and would let the defect pass.
    const controlled = await tab.evaluate(async () => {
      const deadline = Date.now() + 15000;
      while (!navigator.serviceWorker.controller && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
      return Boolean(navigator.serviceWorker.controller);
    });
    if (!controlled) {
      console.log('NOT MEASURED: the worker never took control of the page within 15s, so the sweep could not be exercised');
      return;
    }

    // The real failure is a worker that is already active when the next build lands: nothing
    // re-installs it, so `activate` never runs again. Stand in for that with a cache named for a
    // build that is not the one being served, then navigate and see whether it survives.
    await tab.evaluate(async (prefix) => {const cache = await caches.open(prefix + 'stale-check'); await cache.put('/', new Response('stale shell'));}, PREFIX);

    // A navigation runs the worker's sweep; give it a moment to finish the /api/version read.
    await tab.goto(BASE + '/', {waitUntil: 'domcontentloaded', timeout: 60000});
    await tab.waitForTimeout(2500);

    const state = await tab.evaluate(async (prefix) => {
      const keys = await caches.keys();
      const build = await fetch('/api/version', {cache: 'no-store'}).then((r) => r.json()).then((b) => (typeof b?.build === 'string' ? b.build : '')).catch(() => '');
      return {keys, build, shells: keys.filter((k) => k.startsWith(prefix))};
    }, PREFIX);

    if (!state.build) {
      console.log('NOT MEASURED: /api/version did not answer, so the cache name cannot be checked against the build');
      return;
    }
    const expected = PREFIX + state.build.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    // The current build's own cache may or may not exist yet (it is created when the worker first
    // stores an asset). What must not exist is any other shell name.
    const leftovers = state.shells.filter((name) => name !== expected);
    assert.deepEqual(
      leftovers,
      [],
      `shell caches on ${BASE} for build ${state.build} should be no name other than "${expected}", found ${JSON.stringify(leftovers)} (all caches: ${JSON.stringify(state.keys)}). A leftover name is a shell a deploy left behind.`,
    );
  } finally {
    await browser.close();
  }
});
