import {test, expect} from '@playwright/test';

// The manager's control for the one-tap consent link, driven the way a manager drives it:
// press the button on a member's row and the link, the QR and the revoke appear.
//
// This runs against the panel fixture (GYMOS_PANEL_FIXTURE=1), which renders made-up members
// and needs no database, and it stubs /api/member-consent-link so nothing reaches a club.
// The point is the part a screenshot cannot show: that the button is hydrated and that
// pressing it reaches the route and renders what came back. Without this, the control sat in
// the tree unproven while the page it belongs to was checked by eye.

const LABEL = {ar: 'لينك موافقة', en: 'Consent link'};
const LINK = 'https://example.test/consent/abc.def';

for (const lang of ['ar', 'en'] as const) {
 for (const theme of ['dark', 'light'] as const) {
  test(`manager consent control (${lang}, ${theme}) shows the link, the QR and the revoke`, async ({page}): Promise<void> => {
    const posts: string[] = [];
    // A 1x1 PNG stands in for the QR the server draws; the assertion is that the image the
    // route returned is on the page, not that it decodes.
    const qr = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await page.route('**/api/member-consent-link*', async (route) => {
      const request = route.request();
      if (request.method() === 'GET') {
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({url: LINK, qr})});
        return;
      }
      posts.push(request.postData() ?? '');
      await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({ok: true})});
    });

    await page.goto(`/panel-fixture?lang=${lang}&theme=${theme}&tab=notifications`, {waitUntil: 'domcontentloaded'});

    // Member consent has its own tab, visible whatever the club's plan: open it the way a manager
    // does, by its hook rather than by its words.
    await page.getByTestId('tab-optin').click();

    const button = page.getByRole('button', {name: LABEL[lang]}).first();
    await expect(button, 'the consent link button is on a member row').toBeVisible();
    await button.click();

    const card = page.locator('.consent-link-card');
    await expect(card, 'pressing the button shows the link card').toBeVisible();
    await expect(card.locator('bdi'), 'the card shows the link the route returned').toHaveText(LINK);
    await expect(card.locator('img'), 'the card shows the QR the route returned').toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `the card pushes the page sideways by ${overflow}px`).toBeLessThanOrEqual(1);
    const clipped = await card.locator('bdi').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(clipped, `the link text is clipped by ${clipped}px`).toBeLessThanOrEqual(1);

    await card.getByRole('button', {name: lang === 'ar' ? 'إلغاء اللينك' : 'Revoke the link'}).click();
    await expect.poll(() => posts.length, 'revoking reaches the route').toBe(1);
    expect(posts[0], 'revoke names the member and the action').toContain('"action":"revoke"');
    await expect(card, 'the card closes once the link is revoked').toBeHidden();
  });
 }
}
