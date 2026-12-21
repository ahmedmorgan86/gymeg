// A name someone typed is not a sentence. The club hub greeting used to read
// «أهلًا، Test Club» with «Owner (delete me)» on the next line: the name was a <bdi>, but an
// inline bdi still breaks at its own spaces, so the direction change landed inside the name
// and the closing «me)» was stranded alone on a line. The same break put a club card's dash
// at the end of a line. This spec renders the real hub with the name the live account
// carries and holds the shape that fixed it: the whole name in one element, the Arabic
// sentence keeping its own direction, and nothing pushed sideways at 390.
import {readFileSync} from 'node:fs';
import {test, expect} from '@playwright/test';

const servers: {clubhubAr: string; clubhubEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));
const LONG_NAME = 'Test Club Owner (delete me)';

test('a long typed name stays one unit inside the Arabic greeting at 390', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubAr}?lang=ar&name=${encodeURIComponent(LONG_NAME)}`);
  const hero = page.locator('.commercial-hero h1').first();
  await hero.waitFor();

  // One element carries the whole name: no text node of it is split across siblings.
  const name = hero.locator('.user-name').first();
  await expect(name).toHaveCount(1);
  await expect(name).toHaveText(LONG_NAME);

  // The sentence around it keeps its own direction, and the name isolates its own.
  const shape = await page.evaluate((expected) => {
    const h1 = document.querySelector('.commercial-hero h1') as HTMLElement;
    const el = h1.querySelector('.user-name') as HTMLElement;
    const cs = getComputedStyle(el);
    const h1cs = getComputedStyle(h1);
    const r = el.getBoundingClientRect();
    return {
      h1Direction: h1cs.direction,
      unicodeBidi: cs.unicodeBidi,
      display: cs.display,
      text: el.textContent ?? '',
      width: Math.round(r.width),
      docWidth: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      expected,
    };
  }, LONG_NAME);
  expect(shape.h1Direction).toBe('rtl');
  expect(shape.unicodeBidi).toBe('isolate');
  expect(shape.display).toBe('inline-block');
  // Nothing is pushed sideways: the page is not wider than the phone it is drawn on.
  expect(shape.docWidth).toBeLessThanOrEqual(shape.viewport + 1);
  expect(shape.width).toBeLessThanOrEqual(shape.viewport + 1);
});

test('the club card name is isolated the same way', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubAr}?lang=ar`);
  const card = page.locator('.commercial-card h2').first();
  await card.waitFor();
  const name = card.locator('.club-title').first();
  await expect(name).toHaveCount(1);
  const bidi = await name.evaluate((el) => getComputedStyle(el).unicodeBidi);
  expect(bidi).toBe('isolate');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('the English hub keeps the same shape', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${servers.clubhubEn}?lang=en&name=${encodeURIComponent(LONG_NAME)}`);
  const hero = page.locator('.commercial-hero h1').first();
  await hero.waitFor();
  const name = hero.locator('.user-name').first();
  await expect(name).toHaveText(LONG_NAME);
  const dir = await page.evaluate(() => getComputedStyle(document.querySelector('.commercial-hero h1') as HTMLElement).direction);
  expect(dir).toBe('ltr');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

// A club name is user data, and its length is not something the design can choose. A card
// whose title is 80 characters must not become three times as tall as one with 10: the list
// is read by scanning, so the cards keep one height and the full name stays reachable.
const LONG_CLUB = 'Club with an extremely long name that somebody typed in full / نادي اختبار باسم طويل جدًا';
const SHORT_CLUB = 'TEST CLUB 2';

test('an 80 character club name keeps the card the same height at 390', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const height = async (club: string) => {
    await page.goto(`${servers.clubhubAr}?lang=ar&club=${encodeURIComponent(club)}`);
    const card = page.locator('.commercial-card').first();
    await card.waitFor();
    const box = await card.boundingBox();
    const h2 = page.locator('.commercial-card h2').first();
    return {
      card: Math.round(box?.height ?? 0),
      title: await h2.getAttribute('title'),
      h2: Math.round((await h2.boundingBox())?.height ?? 0),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    };
  };
  const long = await height(LONG_CLUB);
  const short = await height(SHORT_CLUB);
  expect(Math.abs(long.card - short.card)).toBeLessThanOrEqual(2);
  expect(long.overflow).toBeLessThanOrEqual(1);
  expect(long.title).toBe(LONG_CLUB);
  // Two clamped lines at 390, never three.
  expect(long.h2).toBeLessThanOrEqual(short.h2 + 40);
});
