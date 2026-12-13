// The accessibility slice: a dialog has to hold the keyboard while it is open.
//
// Three surfaces are covered, all mounted from the real components:
//   - the member PIN dialog (hand-rolled shell)
//   - the console dialog shell (hand-rolled, used for member editing)
//   - the console archive dialog (Radix AlertDialog)
//
// For each: focus lands inside the dialog, Tab and Shift+Tab stay inside it, Escape closes it,
// and focus goes back to the button that opened it.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {dialogsAr: string; dialogsEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const LANGS = [
  {lang: 'ar' as const, url: servers.dialogsAr, pin: 'فتح نافذة الرقم السري', console: 'فتح نافذة الكونسول', archive: 'فتح نافذة الأرشيف'},
  {lang: 'en' as const, url: servers.dialogsEn, pin: 'Open the PIN dialog', console: 'Open the console dialog', archive: 'Open the archive dialog'},
];

async function insideDialog(page: Page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"],[role="alertdialog"]');
    const active = document.activeElement as HTMLElement | null;
    return Boolean(dialog && active && dialog.contains(active));
  });
}

for (const cfg of LANGS) {
  for (const kind of ['pin', 'console', 'archive'] as const) {
    test(`${kind} dialog holds the keyboard and closes on Escape (${cfg.lang})`, async ({page}) => {
      await page.setViewportSize({width: 1280, height: 900});
      await page.goto(cfg.url);
      const trigger = page.getByRole('button', {name: cfg[kind]});
      await trigger.click();
      await page.waitForTimeout(120);

      const dialog = page.locator('[role="dialog"],[role="alertdialog"]').first();
      await expect(dialog).toBeVisible();
      expect(await insideDialog(page), 'focus starts inside the dialog').toBe(true);

      // Tab all the way round: focus must never leave the dialog.
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect(await insideDialog(page), `focus stays inside after Tab ${i + 1}`).toBe(true);
      }
      // And backwards, which is the branch a plain trap usually forgets.
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Shift+Tab');
        expect(await insideDialog(page), `focus stays inside after Shift+Tab ${i + 1}`).toBe(true);
      }

      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      await expect(dialog).toHaveCount(0);
      const back = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.id ?? '');
      expect(back, 'focus returns to the button that opened the dialog').toBe(`open-${kind}`);
    });
  }
}
