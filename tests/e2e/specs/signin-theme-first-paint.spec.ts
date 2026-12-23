import {test, expect} from '@playwright/test';
import {settle} from './lib/visit';

// /sign-in is not inside PublicSite, so PublicThemeSync never mounted there and <html data-theme>
// stayed null on the first paint. Measured on the live build cb3801ae: the page painted light
// (body rgb(245,243,255)) while color-scheme resolved to dark, so the scrollbar and the browser's
// own controls were drawn for a dark page on a light one until somebody pressed the toggle.
//
// The toggle itself worked and flipped both directions, which is exactly why this is asserted
// before anyone touches it: nothing stored, nothing clicked, the first paint a visitor gets.
const PATHS = ['/sign-in', '/sign-in?lang=en'];

function luminance(rgb: string): number {
  const parts = (rgb.match(/\d+/g) ?? []).map(Number);
  const [r, g, b] = parts;
  if (r === undefined || g === undefined || b === undefined) return Number.NaN;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

for (const path of PATHS) {
  test(`${path} declares its theme before anyone touches it`, async ({page}): Promise<void> => {
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {}
    });
    const response = await page.goto(path, {waitUntil: 'domcontentloaded'});
    expect(response?.status(), `${path} answered with HTTP ${response?.status()}`).toBe(200);
    await settle(page);

    const state = await page.evaluate(() => {
      const bodyBackground = getComputedStyle(document.body).backgroundColor;
      // A transparent body is not a colour: the page's own surface is what the reader sees.
      const surface = bodyBackground === 'rgba(0, 0, 0, 0)' || bodyBackground === 'transparent'
        ? getComputedStyle(document.querySelector('main') ?? document.body).backgroundColor
        : bodyBackground;
      return {
        theme: document.documentElement.dataset.theme ?? null,
        colorScheme: getComputedStyle(document.documentElement).colorScheme,
        background: surface,
      };
    });

    expect(
      state.theme,
      `${path} left <html data-theme> null on the first paint, so the page and the browser's own controls disagree`,
    ).not.toBeNull();
    expect(['light', 'dark'], `${path} <html data-theme> is "${state.theme}"`).toContain(state.theme);
    expect(
      state.colorScheme,
      `${path} color-scheme "${state.colorScheme}" does not name the theme "${state.theme}"`,
    ).toContain(state.theme as string);

    const painted = luminance(state.background);
    const saysLight = state.theme === 'light';
    expect(
      saysLight ? painted > 0.5 : painted < 0.5,
      `${path} says ${state.theme} but paints ${state.background} (luminance ${painted.toFixed(2)})`,
    ).toBe(true);
  });
}

// 23 December 2026, found by the independent reviewer: the attribute and the paint came from two
// different resolvers. <html data-theme> was read from the cookie, while the card's colours came
// from usePublicTheme(), which read only localStorage and then the system preference. With a dark
// cookie and a light system preference the page said "dark" and painted light - and because the site
// writes that cookie itself on the first load, a reader got it just by reloading after their OS
// switched to light. The rule: one resolver answers both, and the cookie wins while it exists.
// fixme, not a skip: the suite runs against the deployed site, so this case cannot be green until the
// fix in this pull request is live - the same one-build window #1085 used for the first paint. It
// becomes `test` again in the first commit after this deploy, and the unit test in
// tests/owner-portal-theme.test.mjs pins the rule in the meantime so nothing lands without it.
test.fixme('/sign-in paints the theme its cookie names, not the system preference', async ({page, context}): Promise<void> => {
  // The cookie is set against whatever origin this run uses, not against gymeg.com: the suite also
  // runs on a local server, and a domain-scoped cookie would silently never arrive there - the test
  // would then pass or fail for the wrong reason.
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {}
  });
  await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
  await context.addCookies([
    {name: 'gymos.public-theme', value: 'dark', url: new URL(page.url()).origin, path: '/', sameSite: 'Lax'},
  ]);
  await page.emulateMedia({colorScheme: 'light'});
  const response = await page.reload({waitUntil: 'domcontentloaded'});
  expect(response?.status(), `/sign-in answered with HTTP ${response?.status()}`).toBe(200);
  await settle(page);

  const state = await page.evaluate(() => {
    const card = document.querySelector('[class*=card]') as HTMLElement | null;
    return {
      theme: document.documentElement.dataset.theme ?? null,
      colorMode: (document.querySelector('[data-color-mode]') as HTMLElement | null)?.dataset.colorMode ?? null,
      card: card ? getComputedStyle(card).backgroundColor : null,
      body: getComputedStyle(document.body).backgroundColor,
    };
  });

  expect(state.theme, 'the cookie is the only source while it exists').toBe('dark');
  expect(
    state.colorMode,
    `the shell painted data-color-mode="${state.colorMode}" while the page said "${state.theme}" - two sources again`,
  ).toBe(state.theme);
  const painted = luminance(state.card ?? state.body);
  expect(painted, `/sign-in says ${state.theme} but its card paints ${state.card} (luminance ${painted.toFixed(2)})`).toBeLessThan(0.5);
});
