// A page-by-page sweep of the signed-in app: every section in the sidebar is opened in
// both languages and both widths, and each one must render, raise no console error or
// unhandled rejection, and not scroll sideways on a phone. This is the app-side half of
// the full review; the public pages are covered by tests/harness/crawl.mjs.
//
// The sidebar groups collapse, and which one is open follows the current page, so each
// section is reached the way a person reaches a hidden one: type its name in the section
// search, which opens every group, then pick it.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, url: servers.rtl, search: /ابحث عن قسم/},
  {lang: 'en' as const, url: servers.ltr, search: /Find a section/},
];

for (const c of CASES) {
  test(`every sidebar section renders cleanly (${c.lang})`, async ({page}) => {
    const problems: string[] = [];
    // The local harness serves its bundle with a plain content type, so Chromium logs one
    // MIME complaint that has nothing to do with the app; everything else is a real error.
    const noise = (text: string) => text.includes("unsupported MIME type");
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !noise(msg.text())) problems.push('console: ' + msg.text().slice(0, 160));
    });
    page.on('pageerror', (err) => problems.push('pageerror: ' + String(err).slice(0, 160)));

    await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
    await page.goto(`${c.url}?members=2`);
    await page.locator('.sidebar nav button').first().waitFor();
    await page.waitForTimeout(700);

    const labels = await page.$$eval('.sidebar nav button', (els) =>
      els.map((el) => el.getAttribute('aria-label') ?? '').filter(Boolean),
    );
    expect(labels.length).toBeGreaterThan(10);

    const search = page.getByRole('searchbox', {name: c.search});
    const visited: string[] = [];
    for (const label of labels) {
      await search.fill(label);
      await page.waitForTimeout(120);
      const button = page.getByRole('button', {name: label, exact: true});
      if ((await button.count()) === 0) continue;
      // On a phone the sidebar is a drawer, so the button is off screen until it is opened.
      // Driving the click directly reaches the same handler at both widths.
      await button.first().evaluate((el) => (el as HTMLButtonElement).click());
      await page.waitForTimeout(200);
      const shown = await page.evaluate(() => {
        const main = document.querySelector('main');
        return Boolean(main && (main.innerText || '').trim().length > 0);
      });
      expect(shown, `${label} rendered nothing`).toBe(true);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${label} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
      visited.push(label);
    }
    await search.fill('');
    expect(visited.length, `visited ${visited.length} of ${labels.length}`).toBeGreaterThan(labels.length - 3);
    expect(problems, problems.join(' | ')).toEqual([]);
  });
}
