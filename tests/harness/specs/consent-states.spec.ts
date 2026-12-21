// The consent card, in every state a member can arrive in.
//
// The defect this locks down: the page opened on the member's current answer, so a member whose
// record said "no" - their own no, or one the club recorded for them - saw "we recorded your no"
// and no buttons at all. The only way back to yes was a staff switch, which is the club's word.
// Every state now shows both choices, and says what is on record, when, and who recorded it.
import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type Page} from '@playwright/test';

const servers: {consentAr: string; consentEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const STATES = ['never', 'yes', 'no'] as const;
const LANGS = ['ar', 'en'] as const;
const THEMES = ['light', 'dark'] as const;

async function open(page: Page, state: string, lang: 'ar' | 'en', theme: 'light' | 'dark', by = 'member') {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.addInitScript(([l, th]) => {
    localStorage.setItem('gymos.language', l);
    localStorage.setItem('gymos.public-theme', th);
  }, [lang, theme]);
  const base = lang === 'en' ? servers.consentEn : servers.consentAr;
  await page.goto(`${base}?state=${state}&by=${by}&lang=${lang}`);
}

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`${lang} ${theme} ${state}: both choices are on screen`, async ({page}) => {
        await open(page, state, lang, theme);
        const yes = page.getByRole('button', {name: lang === 'en' ? 'Yes, message me' : 'أيوه، موافق'});
        const no = page.getByRole('button', {name: lang === 'en' ? 'No, do not message me' : 'لأ، مش موافق'});
        await expect(yes).toBeVisible();
        await expect(no).toBeVisible();
        // A recorded answer says what it is; a member who never answered is told nothing extra.
        const recorded = page.locator('p[role="status"]').filter({hasText: lang === 'en' ? /recorded answer|club recorded/ : /المسجّلة|سجّل إجابة/});
        if (state === 'never') await expect(recorded).toHaveCount(0);
        else await expect(recorded).toHaveCount(1);
      });
    }
  }
}

test('a club-recorded answer is named as the club\'s, not the member\'s', async ({page}) => {
  await open(page, 'no', 'en', 'light', 'staff');
  await expect(page.locator('p[role="status"]')).toContainText('The club recorded an answer');
  await expect(page.getByRole('button', {name: 'Yes, message me'})).toBeVisible();
});

for (const lang of LANGS) {
  for (const width of [390, 1280]) {
    test(`${lang} ${width}: the card fits and has no accessibility violations`, async ({page}, testInfo) => {
      // This test sets its own viewport, so it runs once rather than once per project.
      test.skip(testInfo.project.name !== 'desktop-1280', 'the viewport is set explicitly in the test');
      await page.setViewportSize({width, height: width === 390 ? 844 : 900});
      await open(page, 'no', lang, 'light');
      // Nothing spills sideways: the card is the whole page and must not need a horizontal scroll.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      const results = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa']).analyze();
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      await page.screenshot({path: `test-results/consent-${lang}-${width}.png`, fullPage: true});
    });
  }
}
