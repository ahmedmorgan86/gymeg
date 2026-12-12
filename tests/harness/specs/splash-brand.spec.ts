// The splash screen shows the current club's own mark beside the app's mark and
// name, and it moves: an orbiting ring, a floating club badge, a pulsing app badge
// and a scanning progress bar, with a pointer tilt that follows the cursor. The
// club logo is allowed here; everywhere else in the app chrome stays GymEG, which
// app-brand-mark.spec.ts pins.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

// A real PNG, because the saved-identity parser only accepts a valid PNG logo.
const CLUB_LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAWklEQVR42u3PMQEAAAgDoJnc6BpjDyQgdWXm5wEECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBDwewE1lQGBHOAO4wAAAABJRU5ErkJggg==';

const CASES = [
  {lang: 'ar' as const, url: servers.rtl},
  {lang: 'en' as const, url: servers.ltr},
];

async function openSplash(page: Page, c: (typeof CASES)[number]) {
  await page.addInitScript(
    ({lang, logo}) => {
      localStorage.setItem('gymos.language', lang);
      localStorage.setItem('gymos.branding.last', JSON.stringify({owner: 't-A', name: 'Morgan Club', logo}));
    },
    {lang: c.lang, logo: CLUB_LOGO},
  );
  await page.goto(`${c.url}?splash=1&brandName=${encodeURIComponent('Morgan Club')}&logo=${encodeURIComponent(CLUB_LOGO)}`);
  await page.locator('.loading-page.splash .splash-stage').waitFor({timeout: 20000});
  await page.waitForTimeout(700);
}

for (const c of CASES) {
  test(`the splash carries the club mark, the app mark and the app name (${c.lang})`, async ({page}) => {
    await openSplash(page, c);

    // The club's own mark, from the current club.
    const club = await page.locator('.splash-club img').first().getAttribute('src');
    expect(club).toContain('data:image/png');

    // The app's mark and its name are both there, and separate from the club mark.
    const app = await page.locator('.splash-app img').first().getAttribute('src');
    expect(app).toContain('brand-main.svg');
    await expect(page.locator('.splash-app-name')).toHaveText('GymEG');
    await expect(page.locator('.loading-page h1')).toHaveText('Morgan Club');

    // It moves rather than sitting still.
    const animations = await page.evaluate(() =>
      ['.splash-ring', '.splash-club', '.splash-app', '.splash-progress i'].map((sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).animationName : 'missing';
      }),
    );
    for (const name of animations) expect(name).not.toBe('none');

    // And it answers the pointer: the stage tilts away from a flat matrix.
    await page.mouse.move(40, 40);
    await page.waitForTimeout(250);
    const tilt = await page.evaluate(() => getComputedStyle(document.querySelector('.splash-tilt')!).transform);
    expect(tilt).not.toBe('none');
    expect(tilt.startsWith('matrix3d')).toBe(true);
  });
}

// With "reduce motion" on, the splash must stop entirely: no animation and no
// pointer tilt. The club mark, the app mark and the names stay where they are.
test.describe('reduce motion', () => {
  for (const c of CASES) {
    test(`the splash holds still when motion is reduced (${c.lang})`, async ({page}) => {
      await page.emulateMedia({reducedMotion: 'reduce'});
      await openSplash(page, c);
      const before = await page.evaluate(() => getComputedStyle(document.querySelector('.splash-tilt')!).transform);
      await page.mouse.move(30, 30);
      await page.mouse.move(1200, 820);
      await page.waitForTimeout(350);
      const after = await page.evaluate(() => getComputedStyle(document.querySelector('.splash-tilt')!).transform);
      expect(before).toBe('none');
      expect(after).toBe('none');
      const animations = await page.evaluate(() =>
        ['.splash-ring', '.splash-club', '.splash-app', '.splash-progress i'].map((sel) => {
          const el = document.querySelector(sel);
          return el ? getComputedStyle(el).animationName : 'missing';
        }),
      );
      for (const name of animations) expect(name).toBe('none');
      // The marks themselves are still there.
      expect(await page.locator('.splash-club img').first().getAttribute('src')).toContain('data:image/png');
      expect(await page.locator('.splash-app img').first().getAttribute('src')).toContain('brand-main.svg');
      await expect(page.locator('.splash-app-name')).toHaveText('GymEG');
    });
  }
});
