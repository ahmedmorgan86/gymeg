import {test, expect} from '@playwright/test';
import {PUBLIC_PAGES} from './lib/visit';

// Every link in the footer must answer. A 404 in the footer is a visitor walking into a
// wall, and it is invisible to a page-level check because the footer link itself renders
// fine. Redirects are followed: a footer link that leads to sign-in is fine, a footer
// link that leads nowhere is not.
//
// Only the pages that render a footer are walked (see `footer` in lib/visit.ts), and a
// page that is expected to fail is left out until it is fixed.
const PAGES_WITH_FOOTER = PUBLIC_PAGES.filter((spec) => spec.footer && !spec.knownBroken);

for (const spec of PAGES_WITH_FOOTER) {
  test(`footer links on ${spec.name} (${spec.path}) all answer`, async ({page, baseURL}): Promise<void> => {
    // The footer is the same markup at every width, so it is walked once (desktop) instead
    // of twice: the page and its layout are already checked at both widths elsewhere.
    test.skip(test.info().project.name !== 'desktop-1280', 'the footer is width independent');
    await page.goto(spec.path, {waitUntil: 'domcontentloaded'});
    const footer = page.locator('footer').first();
    await expect(footer, `${spec.path} renders no <footer>`).toHaveCount(1);

    const hrefs = await footer.evaluate((element) =>
      Array.from(element.querySelectorAll('a[href]'))
        .map((anchor) => anchor.getAttribute('href') ?? '')
        // Only this site's own links are checked. A partner badge or a social page is not
        // ours to guarantee, and a merge must not wait on someone else's uptime.
        .filter((href) => href.startsWith('/') && !href.startsWith('//')),
    );
    const unique = Array.from(new Set(hrefs));
    expect(unique.length, `${spec.path} footer has no links`).toBeGreaterThan(0);

    const broken: string[] = [];
    for (const href of unique) {
      await test.step(`footer link ${href}`, async () => {
        const url = new URL(href, baseURL!).href;
        // One retry: a single slow answer on a loaded runner is not a broken link, and a
        // link that fails twice is.
        let status = 0;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            status = (await page.request.get(url, {maxRedirects: 10, timeout: 45_000})).status();
          } catch {
            status = -1;
          }
          if (status > 0 && status < 400) break;
        }
        if (status >= 400 || status < 0) broken.push(`${href} -> ${status < 0 ? 'no answer' : `HTTP ${status}`}`);
      });
    }
    expect(broken, `${spec.path} footer links that do not answer`).toEqual([]);
  });
}
