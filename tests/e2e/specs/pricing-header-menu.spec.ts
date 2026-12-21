import {test, expect} from '@playwright/test';

// The pricing page kept the desktop nav with no phone replacement, while the route's loading
// skeleton drew a menu button of its own. On a phone that left the header with a brand, two icon
// buttons and no way to the other public pages - and it is what made cta-targets.spec.ts time out
// on /en/pricing: it clicked the skeleton's button, the button was replaced when the page arrived,
// and the real header had no menu to fall back to (2026-12-21).
//
// The guard is narrow on purpose: the real header, at phone width, has a menu, and the two
// destinations a visitor comes for are behind it and go where their words say. Every locator is
// scoped to the real header, so the loading skeleton can never be what this test measures.
const CASES = [
  {page: '/pricing', features: '/features', pricing: '/pricing'},
  {page: '/en/pricing', features: '/en/features', pricing: '/en/pricing'},
];

for (const item of CASES) {
  test(`${item.page} · the header has a menu at 390 that reaches features and pricing`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.goto(item.page, {waitUntil: 'domcontentloaded'});

    const header = page.locator('header:has([data-testid="assistant-tool"])').first();
    await header.waitFor({state: 'visible', timeout: 30000});

    const menu = header.locator('details summary').first();
    await expect(menu, 'the pricing header has no menu at phone width').toHaveCount(1);
    await menu.click();

    const features = header.locator(`details a[href="${item.features}"]`).first();
    const pricing = header.locator(`details a[href="${item.pricing}"]`).first();
    await expect(features, 'the menu has no link to features').toHaveCount(1);
    await expect(pricing, 'the menu has no link to pricing').toHaveCount(1);
    await expect(features).toBeVisible();
    await expect(pricing).toBeVisible();

    // One way to navigate, not two: the wrapped desktop nav is gone below the breakpoint.
    await expect(header.locator('nav').first()).toBeHidden();
  });
}
