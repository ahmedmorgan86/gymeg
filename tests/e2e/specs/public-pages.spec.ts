import {test, expect} from '@playwright/test';
import {PUBLIC_PAGES, settle, watchConsole, watchFailedRequests} from './lib/visit';

// Every public page, at both widths: it opens with 200, it declares the right language
// and direction, it has a visible heading and a title, and it does not scroll sideways.
//
// The console and request assertions are the stricter half, and they need a deployment
// with a real backend: a branch build served in CI has no database and no messaging
// credentials, so the client-side integration code logs errors that say nothing about the
// change under review. Set E2E_REQUIRE_CLEAN_CONSOLE=1 when the target is a real
// deployment (the nightly job does), and the same pages are also checked for console
// errors and failed requests.
const strict = process.env.E2E_REQUIRE_CLEAN_CONSOLE === '1';

for (const spec of PUBLIC_PAGES) {
  test(`public page ${spec.name} (${spec.path}) opens clean`, async ({page, baseURL}): Promise<void> => {
    // A page in KNOWN-BROKEN is expected to fail and is reported as such; the moment it
    // passes, this test fails and says the allowlist entry has to go. That is how the list
    // empties itself instead of quietly outliving the bug.
    if (spec.knownBroken) test.fail(true, spec.knownBroken);
    const consoleProblems = watchConsole(page);
    const failedRequests = watchFailedRequests(page, new URL(baseURL!).origin);

    const response = await page.goto(spec.path, {waitUntil: 'domcontentloaded'});
    expect(response?.status(), `${spec.path} answered with HTTP ${response?.status()}`).toBe(200);

    const document = await page.evaluate(() => ({lang: document.documentElement.lang, dir: document.documentElement.dir}));
    expect(document.lang, `${spec.path} <html lang>`).toBe(spec.lang);
    expect(document.dir, `${spec.path} <html dir>`).toBe(spec.dir);

    await expect(page.locator('h1').first(), `${spec.path} has a visible <h1>`).toBeVisible();
    expect((await page.title()).trim().length, `${spec.path} has a document title`).toBeGreaterThan(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${spec.path} scrolls sideways by ${overflow}px at this width`).toBeLessThanOrEqual(1);

    await settle(page);
    if (strict) {
      expect(consoleProblems, `${spec.path} logged errors in the browser console`).toEqual([]);
      expect(failedRequests, `${spec.path} had failed requests`).toEqual([]);
    }
  });
}
