// The assistant is reachable from every screen, not just the first one. The workspace has
// 25 sections behind collapsible groups and the member app has six tabs; a screen that
// loses its entry point is invisible until someone taps through all of them, so each one
// is opened and checked here in both languages.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string; memberAr: string; memberEn: string} = JSON.parse(
  readFileSync('test-results/servers.json', 'utf8'),
);

const LANGS = ['ar', 'en'] as const;
// The exact accessible name the launcher carries on both surfaces, so a section that only
// happens to have some other button mentioning the assistant cannot pass this.
const NAME = /^(افتح مساعد GymEG|Open the GymEG assistant)$/i;

/** The launcher is a button whose accessible name carries the word for "assistant". */
async function launcherVisible(page: Page) {
  return page.evaluate((pattern) => {
    const re = new RegExp(pattern, 'i');
    const found = [...document.querySelectorAll('button')].filter(
      (b) => re.test(b.getAttribute('aria-label') || '') || re.test((b.textContent || '').trim()),
    );
    return found.some((b) => {
      const box = b.getBoundingClientRect();
      const style = getComputedStyle(b);
      return box.width > 0 && box.height > 0 && style.visibility !== 'hidden';
    });
  }, NAME.source);
}

for (const lang of LANGS) {
  test(`the assistant is reachable from every workspace section (${lang})`, async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.setViewportSize({width: 1280, height: 900});
    await page.addInitScript((l) => localStorage.setItem('gymos.language', l), lang);
    await page.goto(`${lang === 'en' ? servers.ltr : servers.rtl}?role=owner&assistant=1`);
    await page.waitForSelector('.sidebar nav button', {timeout: 30000});
    await page.waitForTimeout(400);

    const labels = await page.evaluate(() =>
      [...document.querySelectorAll('.sidebar nav button')].map((b) => b.getAttribute('aria-label') || '').filter(Boolean),
    );
    expect(labels.length, 'the sidebar has no sections').toBeGreaterThan(20);

    const missing: string[] = [];
    for (const label of labels) {
      const clicked = await page.evaluate((name) => {
        const button = [...document.querySelectorAll('.sidebar nav button')].find(
          (b) => b.getAttribute('aria-label') === name,
        ) as HTMLElement | undefined;
        if (!button) return false;
        button.click();
        return true;
      }, label);
      expect(clicked, `the section "${label}" is not in the menu`).toBe(true);
      await page.waitForTimeout(200);
      if (!(await launcherVisible(page))) missing.push(label);
    }
    expect(missing, `sections with no assistant entry point: ${missing.join(', ')}`).toEqual([]);
  });

  test(`the assistant is reachable from every member tab (${lang})`, async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.setViewportSize({width: 390, height: 844});
    await page.addInitScript((l) => localStorage.setItem('gymos.language', l), lang);
    await page.goto(lang === 'en' ? servers.memberEn : servers.memberAr);
    await page.waitForSelector('.member-bottom-nav button', {timeout: 30000});
    await page.waitForTimeout(400);

    const tabs = page.locator('.member-bottom-nav button');
    const count = await tabs.count();
    expect(count, 'the member app has no tabs').toBeGreaterThan(3);

    const missing: string[] = [];
    for (let i = 0; i < count; i++) {
      const name = ((await tabs.nth(i).textContent()) || `tab ${i}`).trim();
      await tabs.nth(i).click();
      await page.waitForTimeout(200);
      if (!(await launcherVisible(page))) missing.push(name);
    }
    expect(missing, `tabs with no assistant entry point: ${missing.join(', ')}`).toEqual([]);
  });
}
