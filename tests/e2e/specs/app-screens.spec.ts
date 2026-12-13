import {test, expect} from '@playwright/test';
import {watchConsole} from './lib/visit';

// The apps behind the sign-in screen, checked as a person uses them: sign in with a demo
// club, open the club, walk the main screens and fail on any console error or error
// screen. Read only: it signs in and looks, it never saves, invoices, pays or deletes.
//
// It needs a demo club owner in the environment, so it is skipped (not failed) when the
// credentials are absent.
const email = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_DEMO_PASSWORD;
const missing = !email || !password;

const ERROR_SCREEN = /حدث خطأ|Something went wrong|Application error/i;

test.describe('signed-in app screens', () => {
  test.skip(missing, 'Needs E2E_DEMO_EMAIL and E2E_DEMO_PASSWORD for a demo club owner.');

  test('sign in, open the demo club, and walk the main screens', async ({page}): Promise<void> => {
    const consoleProblems = watchConsole(page);

    await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
    await page.locator('input[name="email"]').fill(email!);
    await page.locator('input[name="password"]').fill(password!);
    await page.getByRole('button', {name: /تسجيل الدخول|Sign in/i}).first().click();

    await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), {timeout: 45_000});
    await expect(page.locator('body'), 'the app rendered an error screen after sign-in').not.toContainText(ERROR_SCREEN);

    // The club list is the first screen after sign-in: it has to offer the demo club.
    const clubLink = page.getByRole('link', {name: /فتح|دخول|Open|Enter/i}).first();
    if (await clubLink.count()) {
      await clubLink.click();
      await page.waitForLoadState('domcontentloaded');
    }
    await expect(page.locator('body'), 'the app rendered an error screen opening the club').not.toContainText(ERROR_SCREEN);

    // The main screens: every in-app destination the navigation offers, opened in turn.
    // The hrefs are collected first and each screen is opened by address, because the
    // navigation re-renders as screens change and a stored element handle goes stale.
    const hrefs = await page.locator('nav a[href]').evaluateAll((nodes) =>
      Array.from(new Set(nodes.map((node) => node.getAttribute('href') ?? ''))).filter((href) => href.startsWith('/')),
    );
    expect(hrefs.length, 'the workspace navigation offered no destinations').toBeGreaterThan(0);

    for (const href of hrefs.slice(0, 20)) {
      await test.step(`screen ${href}`, async () => {
        const response = await page.goto(href, {waitUntil: 'domcontentloaded'});
        expect(response?.status(), `screen ${href} answered ${response?.status()}`).toBeLessThan(400);
        await expect(page.locator('main, [role="main"]').first(), `screen ${href} rendered nothing`).toBeVisible();
        await expect(page.locator('body'), `screen ${href} rendered an error screen`).not.toContainText(ERROR_SCREEN);
      });
    }

    expect(consoleProblems, 'the app logged console errors while walking the screens').toEqual([]);
  });
});
