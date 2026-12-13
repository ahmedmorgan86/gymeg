// The member's unread badge follows the member, not the phone.
//
// Three cases a person hits in real use, each now a cell that fails the build:
//   1. a phone that has never opened the thread shows what is waiting
//   2. a phone whose read marker is old shows only what came after it
//   3. a message that arrived while the app was closed is still unread on the next load
// plus: opening the thread reports the read position to the server and the badge stays off.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {memberAr: string; memberEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const STAFF_AT = '2026-03-15T11:00:00.000Z';

async function open(page: Page, q: Record<string, string | number>) {
  await page.emulateMedia({reducedMotion: 'reduce'});
  const query = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
  await page.goto(servers.memberAr + '?' + query);
}

const badgedTab = (page: Page) => page.locator('.member-bottom-nav button[aria-label*="رسائل جديدة"]');
// The messages tab's own label is «رسائلي»; with unread it carries the count as a suffix.
const messagesTab = (page: Page) => page.locator('.member-bottom-nav button[aria-label^="رسائلي"]');
const profileTab = (page: Page) => page.locator('.member-bottom-nav button[aria-label="بياناتي"]');

test('a phone that has never opened the thread shows every waiting message', async ({page}) => {
  await open(page, {staff: 2});
  await expect(badgedTab(page)).toHaveCount(1);
  await expect(badgedTab(page)).toHaveAttribute('aria-label', /2 رسائل جديدة/);
});

test('a phone whose read marker is old shows only what came after it', async ({page}) => {
  // The marker sits between the two staff messages, so exactly one is still unread.
  await open(page, {staff: 2, seenAt: '2026-03-15T10:59:00.000Z'});
  await expect(badgedTab(page)).toHaveAttribute('aria-label', /1 رسائل جديدة/);
});

test('a message that arrived while the app was closed is still unread on the next load', async ({page}) => {
  await open(page, {staff: 3, seenAt: '2026-03-15T10:58:00.000Z'});
  await expect(badgedTab(page)).toHaveAttribute('aria-label', /2 رسائل جديدة/);
});

test('nothing is unread when the marker is at the newest staff message', async ({page}) => {
  await open(page, {staff: 2, seenAt: STAFF_AT});
  await expect(badgedTab(page)).toHaveCount(0);
});

test('opening the thread reports the read position and the badge stays off', async ({page}) => {
  await open(page, {staff: 2});
  await expect(badgedTab(page)).toHaveCount(1);
  await messagesTab(page).click();
  await expect(badgedTab(page)).toHaveCount(0);
  await expect
    .poll(async () => page.evaluate(() => (window as any).__seenPosts))
    .toEqual([{at: STAFF_AT}]);
  // Back on another tab the badge must not come back for what has just been read.
  await profileTab(page).click();
  await expect(badgedTab(page)).toHaveCount(0);
});
