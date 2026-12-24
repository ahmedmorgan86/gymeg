// The splash is the wait, not a poster. While the club's data is loading it carries the shape of
// the screen that is coming, and when the data lands the club's mark opens into that screen
// instead of the view cutting. Both are pinned here because both are the difference between a
// wait that reads as loading and one that reads as stuck.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

// A real PNG, because the saved-identity parser only accepts a valid PNG logo.
const CLUB_LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAWklEQVR42u3PMQEAAAgDoJnc6BpjDyQgdWXm5wEECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBAgQIAAAQIECBDwewE1lQGBHOAO4wAAAABJRU5ErkJggg==';

function splashUrl(base: string, ms: number) {
  return `${base}?splash=1&splashMs=${ms}&brandName=${encodeURIComponent('Morgan Club')}&logo=${encodeURIComponent(CLUB_LOGO)}`;
}

async function openSplash(page: Page, base: string, ms = 60000) {
  await page.addInitScript((logo) => {
    localStorage.setItem('gymos.language', 'ar');
    localStorage.setItem('gymos.branding.last', JSON.stringify({owner: 't-A', name: 'Morgan Club', logo}));
  }, CLUB_LOGO);
  await page.goto(splashUrl(base, ms));
  await page.locator('.loading-page.splash .splash-stage').waitFor({timeout: 20000});
}

test('the wait shows the shape of the screen that is loading', async ({page}) => {
  await openSplash(page, servers.rtl);
  const skeleton = page.locator('.loading-page.splash .splash-skeleton');
  await expect(skeleton).toBeVisible();

  // The top bar, the stat cards and the table are always there; the rail is the wide layout.
  for (const part of ['.sk-bar', '.sk-cards', '.sk-table']) {
    await expect(page.locator(`.splash-skeleton ${part}`)).toBeVisible();
  }
  if ((page.viewportSize()?.width ?? 0) >= 1000) {
    await expect(page.locator('.splash-skeleton .sk-rail')).toBeVisible();
  }
  expect(await page.locator('.splash-skeleton .sk-cards i').count()).toBe(5);

  // It is a wait, so it moves, and it is grey rather than coloured content.
  const animation = await page.evaluate(() => getComputedStyle(document.querySelector('.splash-skeleton i')!).animationName);
  expect(animation).not.toBe('none');
  const fill = await page.evaluate(() => getComputedStyle(document.querySelector('.splash-skeleton .sk-panel')!).backgroundColor);
  expect(fill).not.toBe('rgba(0, 0, 0, 0)');

  // The club mark, the app mark and the app name are still the centre of it.
  expect(await page.locator('.splash-club img').first().getAttribute('src')).toContain('data:image/png');
  await expect(page.locator('.splash-app-name')).toHaveText('GymEG');
  await expect(page.locator('.loading-page h1')).toHaveText('Morgan Club');
});

test('the mark opens into the app instead of the screen cutting', async ({page}) => {
  await openSplash(page, servers.rtl, 900);

  // Watch from inside the page: the handoff is short and the splash removes itself at the end, so
  // sampling across round trips can miss the element it is measuring.
  const grown = await page.evaluate(() => new Promise<{first: number; last: number; mask: string; shell: boolean}>((resolve) => {
    const started = performance.now();
    const id = setInterval(() => {
      const el = document.querySelector('.loading-page.splash');
      if (!el || !el.classList.contains('splash-leaving')) {
        if (performance.now() - started > 20000) { clearInterval(id); resolve({first: -1, last: -1, mask: '', shell: false}); }
        return;
      }
      clearInterval(id);
      const veil = el.querySelector('.splash-veil') as HTMLElement | null;
      const read = () => Number(getComputedStyle(el).getPropertyValue('--splash-zoom'));
      const first = read();
      const t0 = performance.now();
      const id2 = setInterval(() => {
        if (performance.now() - t0 < 320) return;
        clearInterval(id2);
        const now = document.querySelector('.loading-page.splash');
        resolve({
          first,
          last: now ? Number(getComputedStyle(now).getPropertyValue('--splash-zoom')) : -1,
          mask: veil ? getComputedStyle(veil).maskImage : '',
          shell: Boolean(document.querySelector('.app-shell')),
        });
      }, 30);
    }, 20);
  }));

  // The app is already behind the splash, so the opening reveals it rather than swapping to it.
  expect(grown.shell).toBe(true);
  // The hole is a radial mask at the mark, and it grows instead of appearing whole.
  expect(grown.mask).toContain('radial-gradient');
  expect(grown.first).toBeLessThan(grown.last);
  expect(grown.last).toBeGreaterThan(0.2);

  // And it ends: the splash is gone, the app is the page.
  await expect(page.locator('.loading-page.splash')).toHaveCount(0, {timeout: 5000});
  await expect(page.locator('.app-shell')).toBeVisible();
});

test('with reduce motion on the app appears at once, with no handoff', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await openSplash(page, servers.rtl, 600);
  await page.waitForSelector('.app-shell', {timeout: 20000});
  expect(await page.locator('.loading-page.splash.splash-leaving').count()).toBe(0);
  await expect(page.locator('.loading-page.splash')).toHaveCount(0, {timeout: 5000});
});
