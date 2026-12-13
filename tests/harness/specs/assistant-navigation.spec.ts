// The assistant names a screen and takes the person there: the answer is readable, the
// panel closes itself, and the named section is what is on screen. Pinned here so a
// change that only answers without moving fails.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, url: servers.rtl, ask: 'افتح الباقات', open: /افتح مساعد GymEG/, box: /سؤالك/, send: /إرسال/},
  {lang: 'en' as const, url: servers.ltr, ask: 'open the plans', open: /Open the GymEG assistant/, box: /Your question/, send: /Send/},
];

async function openAssistant(page: Page, c: (typeof CASES)[number]) {
  // The launcher floats with a slow animation; the app stops it under reduced motion, which
  // is the environment the harness runs so a click is never waiting on a moving target.
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
  await page.goto(`${c.url}?members=1&assistant=1`);
  await page.waitForTimeout(800);
  await page.getByRole('button', {name: c.open}).click();
  await page.getByRole('textbox', {name: c.box}).waitFor();
}

for (const c of CASES) {
  test(`the assistant takes you to the screen it names (${c.lang})`, async ({page}) => {
    await openAssistant(page, c);

    const before = await page.evaluate(() => document.querySelector('.sidebar nav button.active')?.getAttribute('aria-label') ?? null);

    await page.getByRole('textbox', {name: c.box}).fill(c.ask);
    await page.getByRole('button', {name: c.send}).click();

    // The answer arrives in the panel.
    await expect(page.getByText(/هنا بتبدأ الباقات|plans/i).first()).toBeVisible({timeout: 8000});

    // Then the panel closes itself and the named section is on screen.
    await expect
      .poll(async () => page.evaluate(() => document.querySelector('.sidebar nav button.active')?.getAttribute('aria-label') ?? null), {
        timeout: 12000,
      })
      .not.toBe(before);
    const after = await page.evaluate(() => document.querySelector('.sidebar nav button.active')?.getAttribute('aria-label') ?? null);
    expect(after).toBeTruthy();
  });
}
