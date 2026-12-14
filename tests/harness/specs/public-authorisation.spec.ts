// The authorisation sweep of the public pages, part one: the sign-in screen.
//
// The defect this exists for already reached production once: a Windows-app settings panel
// rendered on the public sign-in page, so a visitor who had never signed in was shown a
// surface only a signed-in owner should ever see. No test looked at the sign-in page for
// things that do not belong on it, which is why the harness README has carried this item
// since it was written.
//
// It renders the real screen (entries/signin.tsx mounts app/sign-in/login.tsx, no network, no
// database) in both languages at both widths, proves the screen actually rendered, and then
// asserts that none of the app-only surfaces are present. Each marker below is taken from the
// component that owns it, so a panel that reappears is caught by its own words.
//
// The first execution of this file is CI's: it needs the runner that installs Chromium. If a
// marker is wrong the job goes red on the pull request, loudly, which is the point.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {signinAr: string; signinEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {
    lang: 'ar' as const,
    url: servers.signinAr,
    heading: /تسجيل الدخول|إنشاء حسابك/,
    appOnly: [
      {why: 'the console sidebar', selector: 'nav.sidebar, .sidebar, [class*="sidebar"]'},
      {why: 'the account menu', selector: '[aria-label="إعدادات الحساب"], [aria-label="Account settings"]'},
      {why: 'club settings', selector: 'text=إعدادات النادي, text=CLUB SETTINGS'},
      {why: 'the club design studio', selector: 'text=استوديو تصميم ناديك, text=Your club design studio'},
      {why: 'a colour picker from the design studio', selector: 'input[type="color"]'},
      {why: 'the attendance board', selector: 'text=المتواجدون داخل النادي حاليًا, text=Currently inside the club'},
      {why: 'the member console', selector: 'text=إدارة الأعضاء والحضور, text=Members & attendance'},
    ],
  },
  {
    lang: 'en' as const,
    url: servers.signinEn,
    heading: /Sign in|create your account/i,
    appOnly: [
      {why: 'the console sidebar', selector: 'nav.sidebar, .sidebar, [class*="sidebar"]'},
      {why: 'the account menu', selector: '[aria-label="Account settings"], [aria-label="إعدادات الحساب"]'},
      {why: 'club settings', selector: 'text=CLUB SETTINGS, text=إعدادات النادي'},
      {why: 'the club design studio', selector: 'text=Your club design studio, text=استوديو تصميم ناديك'},
      {why: 'a colour picker from the design studio', selector: 'input[type="color"]'},
      {why: 'the attendance board', selector: 'text=Currently inside the club, text=المتواجدون داخل النادي حاليًا'},
      {why: 'the member console', selector: 'text=Members & attendance, text=إدارة الأعضاء والحضور'},
    ],
  },
];

async function open(page: Page, url: string, lang: 'ar' | 'en') {
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), lang);
  await page.goto(url);
}

for (const c of CASES) {
  test(`the sign-in page shows no signed-in surface (${c.lang})`, async ({page}) => {
    await open(page, c.url, c.lang);

    // The screen has to be there before its absences mean anything: its own heading, in its
    // own language, and the email field of the sign-in form.
    const heading = page.locator('h1').first();
    await expect(heading).toBeVisible();
    await expect(heading, 'the sign-in heading is not in this page language').toHaveText(c.heading);
    await expect(page.locator('input[type="email"]').first()).toBeVisible();
    const text = (await page.locator('body').innerText()).trim();
    expect(text.length, 'the sign-in screen rendered no text').toBeGreaterThan(20);

    for (const marker of c.appOnly) {
      await expect(page.locator(marker.selector), `${marker.why} is on the public sign-in page`).toHaveCount(0);
    }
  });
}
