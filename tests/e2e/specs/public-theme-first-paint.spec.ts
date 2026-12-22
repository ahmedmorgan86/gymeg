import {test, expect, type Page} from '@playwright/test';

// Two separate facts, so a green suite never hides the second one behind the first.
//
// 1. The stored theme wins once the page is interactive. The palette is keyed on
//    `main[data-public-theme]`, which the client sets from `gymos.public-theme` through
//    usePublicTheme (app/use-public-theme.ts) - a client hook, so it can only apply after
//    hydration. This case is a real assertion.
//
// 2. The first paint is still the server's placeholder. Measured on the live build: the server
//    renders `main[data-public-theme="dark"]` and `document.documentElement.dataset.theme` is
//    absent from the server HTML, so a visitor whose stored choice is light sees the dark palette
//    painted first and the light one arrive with hydration. That is a defect, recorded here with
//    `test.fail` and tracked as an issue, not fixed in this change: the fix is a server-readable
//    theme (a cookie) or a palette keyed on `html[data-theme]` set by an inline bootstrap, and
//    both are wider than the sign-in guard this branch is for. The moment it is fixed this case
//    starts passing, Playwright reports "passed unexpectedly", and the marker has to go.

const KEY = 'gymos.public-theme';
const PAGES = ['/', '/en'];

async function seedTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript(
    ([k, t]: [string, string]) => {
      try {
        localStorage.setItem(k, t);
      } catch {}
    },
    [KEY, theme] as [string, string],
  );
}

// waitUntil 'commit' returns before the document is parsed, so the sample below lands on
// DOMContentLoaded - the state the first paint uses - rather than after hydration.
async function themeAtDomContentLoaded(page: Page, path: string): Promise<string | null> {
  await page.goto(path, {waitUntil: 'commit'});
  return page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const read = () =>
          (document.querySelector('main[data-public-theme]') as HTMLElement | null)?.dataset.publicTheme ??
          null;
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => resolve(read()), {once: true});
        } else resolve(read());
      }),
  );
}

// PublicThemeSync writes html[data-theme] when it mounts, which is the one signal that the page
// has hydrated; reading main[data-public-theme] before that samples the server placeholder and
// would call a slow render a wrong theme.
async function themeAfterHydration(page: Page): Promise<string | null> {
  await page.waitForFunction(
    () =>
      document.readyState === 'complete' &&
      !!document.documentElement.dataset.theme &&
      !!document.querySelector('main[data-public-theme]'),
    undefined,
    {timeout: 30_000},
  );
  return page.evaluate(
    () => (document.querySelector('main[data-public-theme]') as HTMLElement | null)?.dataset.publicTheme ?? null,
  );
}

for (const theme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`the theme settles on ${theme} after hydration on ${path}`, async ({page}) => {
      await seedTheme(page, theme);
      const settled = await themeAfterHydration(page);
      expect(settled, `${path} must settle on ${theme}`).toBe(theme);
    });

    test(`the first paint on ${path} already carries the ${theme} theme`, async ({page}) => {
      test.fail(
        true,
        'Public pages paint the server placeholder before hydration: the palette is keyed on main[data-public-theme], which the server cannot know. Tracked separately.',
      );
      await seedTheme(page, theme);
      const atDomContentLoaded = await themeAtDomContentLoaded(page, path);
      const settled = await themeAfterHydration(page);
      expect(
        atDomContentLoaded,
        `${path} paints "${atDomContentLoaded}" first and only becomes "${settled}" after hydration`,
      ).toBe(settled);
    });
  }
}
