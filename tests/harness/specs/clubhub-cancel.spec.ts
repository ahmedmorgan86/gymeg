// A club owner can stop a renewal from their own subscription screen, and start it again.
// The promise the screen makes has to be the true one: access runs to the end of the paid
// period, then the account locks with no grace. This spec renders the real hub with a paid
// period and holds three things at 390: the first tap only explains, the second tap posts
// license.cancel for that club, and a cancelled licence shows its end date with a way back.
import {readFileSync} from 'node:fs';
import {test, expect} from '@playwright/test';

const servers: {clubhubAr: string; clubhubEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const actions = (page: import('@playwright/test').Page) =>
  page.evaluate(() => ((window as unknown as {__actions?: unknown[]}).__actions ?? []));

test('cancelling a renewal takes two taps and posts license.cancel', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubEn}?lang=en&licence=active`);
  await page.getByRole('button', {name: 'Subscription & activation'}).click();

  const block = page.locator('.hub-cancel');
  const cancel = block.getByRole('button', {name: 'Cancel renewal'});
  await expect(cancel).toBeVisible();
  // The standing promise is on the screen before any tap.
  await expect(page.locator('.hub-cancel')).toContainText('no grace');

  // First tap explains, and the explanation is where the end date is named; nothing is posted.
  await cancel.click();
  await expect(block.getByRole('alert')).toContainText('locks with no grace');
  await expect(block.getByRole('alert')).toContainText('2027');
  expect(await actions(page)).toEqual([]);

  // Backing out leaves the renewal on and posts nothing.
  await block.getByRole('button', {name: 'Back'}).click();
  await expect(block.getByRole('alert')).toHaveCount(0);
  expect(await actions(page)).toEqual([]);

  // Second run through, confirmed: one action, for this club.
  await cancel.click();
  await block.getByRole('button', {name: 'Yes, cancel renewal'}).click();
  await expect.poll(() => actions(page)).toEqual([{action: 'license.cancel', tenant: 'club-1'}]);

  // Nothing pushed sideways at 390.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('a cancelled licence shows its end date and can be restored', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubEn}?lang=en&licence=cancelled`);
  await page.getByRole('button', {name: 'Subscription & activation'}).click();

  const block = page.locator('.hub-cancel');
  const status = block.getByRole('status').filter({hasText: 'Renewal cancelled'});
  await expect(status).toBeVisible();
  await expect(status).toContainText('2027');
  await expect(block.getByRole('button', {name: 'Cancel renewal'})).toHaveCount(0);

  await block.getByRole('button', {name: 'Turn renewal back on'}).click();
  await expect.poll(() => actions(page)).toEqual([{action: 'license.uncancel', tenant: 'club-1'}]);
});

test('the Arabic screen carries the same two states', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubAr}?lang=ar&licence=active`);
  await page.getByRole('button', {name: 'الاشتراك والتفعيل'}).click();
  await expect(page.locator('.hub-cancel').getByRole('button', {name: 'إلغاء التجديد'})).toBeVisible();

  await page.goto(`${servers.clubhubAr}?lang=ar&licence=cancelled`);
  await page.getByRole('button', {name: 'الاشتراك والتفعيل'}).click();
  await expect(page.locator('.hub-cancel').getByRole('button', {name: 'رجّع التجديد'})).toBeVisible();
});
