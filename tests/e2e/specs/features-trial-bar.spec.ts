import {test, expect, type Page} from '@playwright/test';

// The trial bar on /features.
//
// The rules it has to keep, each one a failure that shipped once in a spec that could not fail:
//
//   1. Hidden at first paint, and visible before anything is measured. A hidden bar returns zero
//      rects, so a containment test on a hidden element passes trivially.
//   2. The bar's box clears the WhatsApp control and the assistant launcher in physical terms, in
//      both languages. The launcher is physically right in both directions, and its English box is
//      125x85 against 104x85 in Arabic, so the English width is the one that has to clear.
//   3. The footer's links stay clickable while the bar would otherwise be up: the footer reserves
//      35px above 480 and 104px on phones, so a fixed bar over it covers links.
//   4. A group's own trial line hides the bar, which is why the bar needs no dismiss.
//   5. At 390x640 the sticky index and the bar leave the reading area at 60% or more.
const CASES = [
  {lang: 'ar', path: '/features'},
  {lang: 'en', path: '/en/features'},
];
const WIDTHS = [
  {width: 320, height: 568},
  {width: 390, height: 844},
  {width: 768, height: 1024},
  {width: 1280, height: 900},
];

const bar = (page: Page) => page.locator('[role="region"][aria-label*="GymEG"], [role="region"][aria-label*="GymEG trial"]').first();
const launcher = (page: Page) => page.locator('.gymeg-embed__button').first();

const overlaps = (a: {x: number; y: number; width: number; height: number}, b: {x: number; y: number; width: number; height: number}) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const item of CASES) {
  for (const size of WIDTHS) {
    test(`${item.path} ${size.width}x${size.height} · the bar is hidden at first paint, then clears the floating assistant`, async ({page}) => {
      await page.setViewportSize({width: size.width, height: size.height});
      await page.goto(item.path, {waitUntil: 'domcontentloaded'});

      const region = bar(page);
      await expect(region, 'the bar is not in the DOM at all').toHaveCount(1);
      await expect(region, 'the bar is visible before the reader scrolls past the hero').toBeHidden();

      // Past the hero: the bar must be visible before any rect is trusted.
      //
      // This used to scroll to 35% of document.body.scrollHeight, measured right after
      // domcontentloaded - while images and fonts were still loading, so the height was a fraction
      // of the final one and 35% of it landed inside the hero. The hero was still on screen, the
      // bar correctly stayed hidden, and the check failed on all four widths for a reason that had
      // nothing to do with the bar. Wait for the load and for the height to stop moving, then
      // scroll past the hero element itself instead of guessing a fraction of the page.
      await page.waitForLoadState('load');
      await page.waitForFunction(() => {
        const height = document.body.scrollHeight;
        const previous = (window as unknown as {__lastHeight?: number}).__lastHeight;
        (window as unknown as {__lastHeight?: number}).__lastHeight = height;
        return previous === height;
      }, undefined, {timeout: 15_000, polling: 250});
      await page.evaluate(() => {
        const hero = document.querySelector('[data-trial-hero]');
        if (hero) window.scrollTo(0, hero.getBoundingClientRect().bottom + window.scrollY + 40);
        else window.scrollTo(0, Math.round(document.body.scrollHeight * 0.35));
      });
      await expect(region, 'the bar never appeared after the hero left the viewport').toBeVisible();
      const box = await region.boundingBox();
      expect(box, 'a visible bar has no box').not.toBeNull();
      expect(box!.height).toBeGreaterThan(40);

      const viewport = page.viewportSize()!;
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);

      const launcherBox = await launcher(page).boundingBox();
      if (launcherBox) {
        expect(overlaps(box!, launcherBox), `the bar covers the assistant launcher at ${size.width} (${item.lang})`).toBe(false);
        const buttonBox = await region.locator('a').first().boundingBox();
        expect(buttonBox, 'the bar has no button').not.toBeNull();
        expect(overlaps(buttonBox!, launcherBox), `the bar's button covers the launcher at ${size.width} (${item.lang})`).toBe(false);
      }
    });
  }

  test(`${item.path} · the footer's links stay clickable, and the bar hides for it`, async ({page}) => {
    await page.setViewportSize({width: 768, height: 1024});
    await page.goto(item.path, {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const region = bar(page);
    await expect(region, 'the bar stays up over the footer').toBeHidden();
    const footerLink = page.locator('footer a').first();
    await expect(footerLink).toBeVisible();
    const href = await footerLink.getAttribute('href');
    expect(href, 'a footer link has no href').toBeTruthy();
    await footerLink.click({trial: true});
  });

  // On a phone any group line outranks the bar, because the room is tight and the lines are close
  // together. Above 480 only a line that carries a button outranks it: a plain link line is a weaker
  // invitation than the bar, and yielding to it left the bar visible at 4 of 18 sampled positions at
  // 1280, which made it nearly pointless on the width with the most room.
  test(`${item.path} · a phone hides the bar for any line, a desktop only for a button line`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.goto(item.path, {waitUntil: 'domcontentloaded'});
    const anyLine = page.locator('[data-trial-line]').first();
    await anyLine.scrollIntoViewIfNeeded();
    await expect(anyLine).toBeVisible();
    await expect(bar(page), 'the bar duplicates a group line that is already on screen at 390').toBeHidden();

    await page.setViewportSize({width: 1280, height: 900});
    const buttonLine = page.locator('[data-trial-line="button"]').first();
    await buttonLine.scrollIntoViewIfNeeded();
    await expect(buttonLine).toBeVisible();
    await expect(bar(page), 'the bar duplicates a button line that is already on screen at 1280').toBeHidden();

    const linkLine = page.locator('[data-trial-line="link"]').first();
    await linkLine.scrollIntoViewIfNeeded();
    await expect(linkLine).toBeVisible();
    const box = await bar(page).boundingBox();
    const lineBox = await linkLine.boundingBox();
    if (box && lineBox) {
      // The bar is allowed to stay up over a link line, but never on top of it.
      expect(box.y).toBeGreaterThan(lineBox.y + lineBox.height);
    }
  });

  test(`${item.path} · 390x640 keeps 60% of the screen for reading`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 640});
    await page.goto(item.path, {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => window.scrollTo(0, Math.round(document.body.scrollHeight * 0.35)));
    const region = bar(page);
    await expect(region).toBeVisible();
    const barBox = (await region.boundingBox())!;
    const indexBox = (await page.locator('nav[aria-label], div').filter({has: page.locator('a[href="#limits"]')}).first().boundingBox())!;
    const reading = barBox.y - (indexBox.y + indexBox.height);
    expect(reading / 640, `only ${Math.round((reading / 640) * 100)}% of the screen is left for reading`).toBeGreaterThanOrEqual(0.6);
  });
}
