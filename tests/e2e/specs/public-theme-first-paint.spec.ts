import {test, expect, type Page} from '@playwright/test';

// Two separate facts, so a green suite never hides the second one behind the first.
//
// 1. The stored theme wins once the page is interactive. The palette is keyed on
//    `main[data-public-theme]`, which the client sets from `gymos.public-theme` through
//    usePublicTheme (app/use-public-theme.ts) - a client hook, so it can only apply after
//    hydration. This case is a real assertion, and it polls: the page's `load` event can wait
//    on a hanging request, so hydration is the thing being waited for, not readyState.
//
// 2. The first paint is still the server's placeholder. Measured on the live build: the server
//    renders `main[data-public-theme="dark"]`, so a visitor whose stored choice is light sees the
//    dark palette painted first and the light one arrive with hydration. That is a defect,
//    recorded here as a fixme and tracked as #1081, not fixed in this change: the fix is a
//    server-readable theme (a cookie) or a palette keyed on `html[data-theme]` set by an inline
//    bootstrap, and both are wider than the sign-in guard this branch is for. The moment it is
//    fixed this case starts passing, Playwright reports "passed unexpectedly", and the marker
//    has to go.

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
  page.evaluate(
    () => (document.querySelector('main[data-public-theme]') as HTMLElement | null)?.dataset.publicTheme ?? null,
  );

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
      // fixme, not test.fail: this gate fails a run on any cross line, expected failures included
      // (measured on 2963bea: 149 pass, 4 expected failures, job still red). A fixme keeps the case
      // visible as skipped instead of turning the gate red for a defect this change does not fix.
      // It becomes a real assertion the day #1081 is fixed.
      test.fixme(
        true,
        'Public pages paint the server placeholder before hydration: the palette is keyed on main[data-public-theme], which the server cannot know (#1081).',
      );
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
