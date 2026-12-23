import {test, expect, type Page} from '@playwright/test';

// Two separate facts, so a green suite never hides the second one behind the first.
//
// 1. The stored theme wins once the page is interactive. The client writes `html[data-theme]`
//    from `gymos.public-theme` through usePublicTheme (app/use-public-theme.ts), the same
//    attribute the palette is keyed on. This case polls: the page's `load` event can wait on a
//    hanging request, so hydration is the thing being waited for, not readyState.
//
// 2. The first paint already carries the reader's theme. The palette is keyed on
//    `html[data-theme]` (#1081), which the root layout renders from the cookie and the inline
//    bootstrap writes before anything is painted, so the sample at DOMContentLoaded and the
//    settled value are the same one.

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

const painted = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.documentElement.dataset.theme ?? null);

// waitUntil 'commit' returns before the document is parsed, so the sample below lands on
// DOMContentLoaded - the state the first paint uses - rather than after hydration.
async function themeAtDomContentLoaded(page: Page, path: string): Promise<string | null> {
  await page.goto(path, {waitUntil: 'commit'});
  return page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const read = () => document.documentElement.dataset.theme ?? null;
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => resolve(read()), {once: true});
        } else resolve(read());
      }),
  );
}

for (const theme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`the theme settles on ${theme} after hydration on ${path}`, async ({page}) => {
      await seedTheme(page, theme);
      await page.goto(path, {waitUntil: 'domcontentloaded'});
      await expect
        .poll(() => painted(page), {timeout: 20_000, message: `${path} must settle on ${theme}`})
        .toBe(theme);
    });

    test(`the first paint on ${path} already carries the ${theme} theme`, async ({page}) => {
      await seedTheme(page, theme);
      const atDomContentLoaded = await themeAtDomContentLoaded(page, path);
      await expect.poll(() => painted(page), {timeout: 20_000}).toBe(theme);
      const settled = await painted(page);
      expect(
        atDomContentLoaded,
        `${path} paints "${atDomContentLoaded}" first and only becomes "${settled}" after hydration`,
      ).toBe(settled);
    });
  }
}
