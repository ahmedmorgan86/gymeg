// Uploading a club logo must not change the GymEG app mark. Reported from a real
// screen at 9:04pm: with a club logo uploaded, the sidebar brand block showed the
// club logo next to the GymEG wordmark, so the app looked like it had changed its
// own logo. The app brand slots keep the GymEG mark; the club logo stays where the
// club is named, which in the sidebar is the club row below.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, url: servers.rtl},
  {lang: 'en' as const, url: servers.ltr},
];

// A 1x1 red PNG, so a club logo exists and is a valid uploaded image.
const CLUB_LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function openWorkspace(page: Page, c: (typeof CASES)[number]) {
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
  await page.goto(`${c.url}?members=1&logo=${encodeURIComponent(CLUB_LOGO)}`);
  await page.locator('.sidebar .brand-mark').waitFor();
  await page.waitForTimeout(600);
}

for (const c of CASES) {
  test(`the app mark stays GymEG when the club has a logo (${c.lang})`, async ({page}) => {
    await openWorkspace(page, c);

    // The app brand slot: always the GymEG mark, never the club logo.
    const brandSrc = await page.locator('.sidebar .brand-mark img').first().getAttribute('src');
    expect(brandSrc).toContain('brand-main.svg');
    expect(brandSrc).not.toContain('data:image');

    // The wordmark beside it still reads GymEG.
    await expect(page.locator('.sidebar .brand-word')).toContainText('Gym');

    // The club row keeps the club logo: that is where the club is named.
    const clubSrc = await page.locator('.sidebar .workspace-switch .club-avatar img').first().getAttribute('src');
    expect(clubSrc).toContain('data:image/png');

    // The page icon is the app's own, not the club logo.
    const icons = await page.evaluate(() =>
      Array.from(document.head.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]')).map((l) =>
        l.getAttribute('href') ?? '',
      ),
    );
    for (const href of icons) expect(href).not.toContain('data:image');
    const manifest = await page.evaluate(
      () => document.head.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? '',
    );
    expect(manifest).not.toContain('/api/branding/manifest');
  });
}
