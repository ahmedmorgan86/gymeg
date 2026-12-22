import {test, expect, type Page} from '@playwright/test';

// The public pages' palette does not come from html[data-theme].
//
// Measured on the live build 98604b74: document.documentElement.dataset.theme is null on /
// and /en, before and after hydration. The palette is main[data-public-theme] plus
// main[data-color-mode]: the server renders a placeholder ('dark') and the client replaces it
// once React hydrates. A visitor whose theme is light therefore sees the dark palette painted
// first - 321ms of it, measured at 1280x800 - and only then the light one.
//
// This spec drives the theme the way the app does, localStorage['gymos.public-theme'] plus a
// reload, and then asks the question the first paint turns on: is the attribute already final
// when the DOM is parsed? A test that set the attribute by hand would pass against a page that
// never enters that state, which is the failure this spec exists to catch.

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

async function themeAfterHydration(page: Page): Promise<string | null> {
  await page.waitForFunction(
    () => document.readyState === 'complete' && !!document.querySelector('main[data-public-theme]'),
    undefined,
    {timeout: 30_000},
  );
  return page.evaluate(
    () => (document.querySelector('main[data-public-theme]') as HTMLElement | null)?.dataset.publicTheme ?? null,
  );
}

for (const theme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`the first paint on ${path} already carries the ${theme} theme`, async ({page}) => {
      await seedTheme(page, theme);
      const atDomContentLoaded = await themeAtDomContentLoaded(page, path);
      const settled = await themeAfterHydration(page);
      expect(settled, `${path} must settle on ${theme}`).toBe(theme);
      expect(
        atDomContentLoaded,
        `${path} paints "${atDomContentLoaded}" first and only becomes "${settled}" after hydration`,
      ).toBe(settled);
    });
  }
}
