import {test, expect} from '@playwright/test';
import {PUBLIC_PAGES} from './lib/visit';

// Every link in the footer must answer. A 404 in the footer is a visitor walking into a
// wall, and it is invisible to a page-level check because the footer link itself renders
// fine. Redirects are followed: a footer link that leads to sign-in is fine, a footer
// link that leads nowhere is not.
for (const spec of PUBLIC_PAGES) {
  test(`footer links on ${spec.name} (${spec.path}) all answer`, async ({page, baseURL}) => {
    await page.goto(spec.path, {waitUntil: 'domcontentloaded'});
    const footer = page.locator('footer').first();
    await expect(footer, `${spec.path} has no footer`).toHaveCount(1);

    const hrefs = await footer.evaluate((element) =>
      Array.from(element.querySelectorAll('a[href]'))
        .map((anchor) => anchor.getAttribute('href') ?? '')
        .filter((href) => href && !href.startsWith('#') && !href.startsWith('mailto:') && !href.startsWith('tel:')),
    );
    const unique = Array.from(new Set(hrefs));
    expect(unique.length, `${spec.path} footer has no links`).toBeGreaterThan(0);

    const broken: string[] = [];
    for (const href of unique) {
      await test.step(`footer link ${href}`, async () => {
        const response = await page.request.get(new URL(href, baseURL!).href, {maxRedirects: 10});
        const status = response.status();
        if (status >= 400) broken.push(`${href} -> HTTP ${status}`);
      });
    }
    expect(broken, `${spec.path} footer links that do not answer`).toEqual([]);
  });
}
