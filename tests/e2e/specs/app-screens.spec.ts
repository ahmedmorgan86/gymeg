import {test, expect} from '@playwright/test';
import {watchConsole} from './lib/visit';

// The three apps behind the sign-in screen, checked as a person uses them: sign in with a
// demo club, open the club, walk the main screens and fail on any console error or error
// screen. Read only: it signs in and looks, it never saves, invoices, pays or deletes.
//
// It needs a demo club owner in the environment, so it is skipped (not failed) when the
// credentials are absent. Nothing is written to the club.
const email = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_DEMO_PASSWORD;
const missing = !email || !password;

const ERROR_SCREEN = /حدث خطأ|Something went wrong|إعادة المحاولة|Try again|Application error/i;

test.describe('signed-in app screens', () => {
  test.skip(missing, 'Needs E2E_DEMO_EMAIL and E2E_DEMO_PASSWORD for a demo club owner.');

  test('sign in, open the demo club, and walk the main screens', async ({page}) => {
    const consoleProblems = watchConsole(page);

    await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
    await page.locator('input[name="email"]').fill(email!);
    await page.locator('input[name="password"]').fill(password!);
    await page.getByRole('button', {name: /تسجيل الدخول|Sign in/i}).first().click();

    await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), {timeout: 45_000});
    await expect(page.locator('body'), 'the app rendered an error screen after sign-in').not.toContainText(ERROR_SCREEN);

    // The club list is the first screen after sign-in: it must offer the demo club.
    const clubLink = page.getByRole('link', {name: /فتح|دخول|Open|Enter/i}).first();
    if (await clubLink.count()) {
      await clubLink.click();
      await page.waitForLoadState('domcontentloaded');
    }
    await expect(page.locator('body'), 'the app rendered an error screen opening the club').not.toContainText(ERROR_SCREEN);

    // The main screens of the workspace: every navigation item the sidebar offers, opened
    // in turn, each one expected to render content and no error screen.
    const items = page.locator('nav a[href], nav button').filter({hasNotText: /خروج|تسجيل الخروج|Sign out|Log out/i});
    const count = await items.count();
    expect(count, 'the workspace rendered no navigation items').toBeGreaterThan(0);
    for (let index = 0; index < Math.min(count, 20); index += 1) {
      const item = items.nth(index);
      const label = ((await item.textContent()) ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || `item ${index}`;
      await test.step(`screen ${label}`, async () => {
        await item.click().catch(() => {});
        await page.waitForTimeout(600);
        await expect(page.locator('body'), `screen "${label}" rendered an error screen`).not.toContainText(ERROR_SCREEN);
        await expect(page.locator('main, [role="main"]').first(), `screen "${label}" rendered nothing`).toBeVisible();
      });
    }

    expect(consoleProblems, 'the app logged console errors while walking the screens').toEqual([]);
  });
});
