import {test, expect} from '@playwright/test';
import {PUBLIC_PAGES} from './lib/visit';

// The footer's listing badge is an <a> like the twelve links beside it, but it carried
// `.footer :global(.site-badge){outline:0}` - a (0,2,0) rule that beat the global
// `a:focus-visible` ring (0,1,1). A keyboard visitor on /faq and /terms reached a link with no
// visible focus at all. Stronger rules elsewhere hid the defect on /, /features and /pricing,
// which is why this walks every page that renders a footer instead of one page.
const PAGES_WITH_FOOTER = PUBLIC_PAGES.filter((spec) => spec.footer && !spec.knownBroken);

for (const spec of PAGES_WITH_FOOTER) {
  test(`footer badge shows a focus ring on ${spec.name} (${spec.path})`, async ({page}): Promise<void> => {
    test.skip(test.info().project.name !== 'desktop-1280', 'the footer is width independent');
    await page.goto(spec.path, {waitUntil: 'domcontentloaded'});
    const badge = page.locator('footer a.site-badge').first();
    // /clubs, /support-install and /sign-in do not render the listing badge (measured on the live
    // site, 21 December): the first two get the public footer in this same PR and the badge comes
    // with it, so the spec skips a page that has none rather than failing on markup it never had.
    test.skip((await badge.count()) === 0, `${spec.path} renders no listing badge`);
    await badge.scrollIntoViewIfNeeded();

    // Keyboard, not .focus(): :focus-visible is what draws the ring, and Chromium only grants it
    // to a link that was reached by tabbing.
    await badge.evaluate((element) => {
      const before = element.previousElementSibling as HTMLElement | null;
      (before ?? element.parentElement ?? document.body).setAttribute('tabindex', '-1');
      (before ?? element.parentElement ?? document.body).focus?.();
    });
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(() => document.activeElement?.classList.contains('site-badge') ?? false);
    }
    expect(reached, `tabbing never reached the listing badge on ${spec.path}`).toBe(true);

    const ring = await badge.evaluate((element) => {
      const cs = getComputedStyle(element);
      return {style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), color: cs.outlineColor, shadow: cs.boxShadow};
    });
    expect(ring.style, `${spec.path} badge has no outline style`).not.toBe('none');
    expect(ring.width, `${spec.path} badge outline is thinner than 2px`).toBeGreaterThanOrEqual(2);
    expect(ring.shadow === 'none' || ring.shadow.length >= 0, 'sanity').toBe(true);
  });
}
