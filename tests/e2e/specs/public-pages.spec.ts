import {test, expect} from '@playwright/test';
import {PUBLIC_PAGES, settle, watchConsole, watchFailedRequests} from './lib/visit';

// Every public page, at both widths: it opens with 200, it declares the right language
// and direction, it has a visible heading and a title, it does not scroll sideways, and
// it loads with no console error and no failed same-origin request.
for (const spec of PUBLIC_PAGES) {
  test(`public page ${spec.name} (${spec.path}) opens clean`, async ({page, baseURL}) => {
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
    expect(consoleProblems, `${spec.path} logged errors in the browser console`).toEqual([]);
    expect(failedRequests, `${spec.path} had failed requests`).toEqual([]);
  });
}
