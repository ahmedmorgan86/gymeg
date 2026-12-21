// Where the assistant lives, and that a person can reach it.
//
// 19 December (the owner's call): the workspace stopped drawing a floating launcher and the
// assistant became a button in the top bar. The member app keeps its pill. This spec used to
// assert the float itself, which is why it failed the moment the design changed: it measured a
// shape that no longer exists. It now proves the thing that actually matters on each surface -
// there is an entry, it is on screen at this width, nothing covers it, and opening it opens the
// panel - and on the workspace it also proves the old floating launcher is really gone.
import {readFileSync} from 'node:fs';
import {test, expect} from '@playwright/test';

const servers: {rtl: string; ltr: string; memberAr: string; memberEn: string} = JSON.parse(
  readFileSync('test-results/servers.json', 'utf8'),
);

const CASES = [
  {lang: 'ar' as const, name: 'workspace' as const, url: servers.rtl},
  {lang: 'en' as const, name: 'workspace' as const, url: servers.ltr},
  {lang: 'ar' as const, name: 'member' as const, url: servers.memberAr},
  {lang: 'en' as const, name: 'member' as const, url: servers.memberEn},
];

for (const c of CASES) {
  test(`the assistant entry is on screen and opens the panel (${c.name}, ${c.lang})`, async ({page}) => {
    await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
    await page.goto(c.url);
    await page.waitForTimeout(900);

    const entry = c.name === 'workspace'
      ? page.locator('.assistant-topbar-button')
      : page.locator('.member-assistant-pill, .member-assistant button').first();
    await expect(entry, `the ${c.name} surface has an assistant entry`).toBeVisible();

    const box = await entry.boundingBox();
    expect(box, 'the entry has no box').not.toBeNull();
    const viewport = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);

    // A button that is drawn but covered is not an entry point: ask the browser what a thumb
    // would actually land on.
    const reachable = await entry.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit && (hit === el || el.contains(hit)));
    });
    expect(reachable, 'nothing covers the assistant entry').toBe(true);

    // The member pill animates continuously, so Playwright's stability wait never settles on it.
    // What a thumb does is what matters: the element under the finger's point must be the pill
    // itself, and activating that element must open the panel. The workspace button is a plain
    // bar button and is clicked normally.
    if (c.name === 'workspace') {
      await entry.click();
    } else {
      const activated = await entry.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement | null;
        if (!hit || !(hit === el || el.contains(hit))) return false;
        // What sits at that point is usually the pill's own icon, not the button element: walk up
        // to the button the point belongs to, and refuse anything outside the entry.
        const target = (hit.closest('button') ?? hit) as HTMLElement;
        if (!(target === el || el.contains(target))) return false;
        target.click();
        return true;
      });
      expect(activated, 'the point under the finger belongs to the assistant pill').toBe(true);
      await page.waitForTimeout(600);
    }
    const panel = c.name === 'workspace'
      ? page.locator('[data-assistant="open"]')
      : page.locator('.member-assistant-panel');
    await expect(panel, 'opening the entry opens the assistant').toBeVisible();

    if (c.name === 'workspace') {
      expect(await page.locator('.launcherWrap').count(), 'the workspace draws no floating launcher any more').toBe(0);
    }
  });
}
