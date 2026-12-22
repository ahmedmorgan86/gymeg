import {test, expect, type Page} from '@playwright/test';

// The public pages' palette does not come from html[data-theme].
//
// Measured on the live build cb3801ae: the server renders `main[data-public-theme="dark"]` on `/`
// as a placeholder, and `document.documentElement.dataset.theme` is absent from the server HTML
// entirely - `<html lang="ar" dir="rtl">`, nothing else. The palette is `main[data-public-theme]`
// plus `main[data-color-mode]`, and the client replaces the placeholder once React hydrates. A
// visitor whose theme is light therefore sees the dark palette painted first, and only then the
// light one. `/pricing` carries no `data-public-theme` at all: it renders its own `<main>`.
//
// So this spec is expected to fail today, and it is written to say so rather than to be skipped:
// `test.fail` keeps the suite green while recording the defect, and the moment the placeholder is
// fixed the test passes, Playwright reports "passed unexpectedly", and the marker has to go. A
// test that set the attribute by hand would pass against a page that never enters that state,
// which is the failure this exists to catch.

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
      // This was recorded as an expected failure while the placeholder was still there (measured on
      // cb3801ae). The page now declares its theme before hydration, so the case is a real assertion:
      // if it ever regresses, this fails instead of quietly passing as "expected to fail".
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
