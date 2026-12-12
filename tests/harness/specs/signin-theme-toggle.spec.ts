// The theme button on the sign-in screen had a hard-coded Arabic accessible name, so
// an English screen reader announced «الوضع الليلي» while the visible text said
// "Dark". The name now comes from the page's own translation function and describes
// the next action. Four cases: Arabic and English, light and dark.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {signinAr: string; signinEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, theme: 'dark' as const, url: servers.signinAr, name: 'التبديل للوضع الفاتح'},
  {lang: 'ar' as const, theme: 'light' as const, url: servers.signinAr, name: 'التبديل للوضع الداكن'},
  {lang: 'en' as const, theme: 'dark' as const, url: servers.signinEn, name: 'Switch to light mode'},
  {lang: 'en' as const, theme: 'light' as const, url: servers.signinEn, name: 'Switch to dark mode'},
];

const toggle = (page: Page) =>
  page.getByRole('button', {name: /^(التبديل للوضع|Switch to (light|dark) mode)/}).first();

async function open(page: Page, c: (typeof CASES)[number]) {
  await page.goto(`${c.url}?lang=${c.lang}&theme=${c.theme}`);
  await toggle(page).waitFor();
  await page.waitForTimeout(400);
}

for (const c of CASES) {
  test(`the theme button announces the next action in ${c.lang}, ${c.theme}`, async ({page}) => {
    await open(page, c);
    await expect(toggle(page)).toHaveAttribute('aria-label', c.name);

    // Changing the theme flips the name, and the button keeps working from the keyboard.
    await toggle(page).focus();
    await expect(toggle(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const flipped = c.theme === 'dark' ? CASES.find((x) => x.lang === c.lang && x.theme === 'light')!.name : CASES.find((x) => x.lang === c.lang && x.theme === 'dark')!.name;
    await expect(toggle(page)).toHaveAttribute('aria-label', flipped);
  });
}
