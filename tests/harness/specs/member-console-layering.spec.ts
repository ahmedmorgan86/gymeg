// The member console pins its table header under the app bar and shows a search card
// above the table. While the search card floated (position:sticky), it pinned at the
// viewport top and painted over the first rows, so a row that slid under the header
// could not be clicked or tapped: the card's filter strip took the hit instead.
//
// This spec drives the real console against a synthetic club of 30 members, filters the
// table, scrolls it, and checks that the first row below the pinned header is the
// topmost element at its own point, in Arabic and English. It also checks the phone
// layout, where the assistant launcher sits at the end of the page and must never cover
// a row action.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

// global-setup.ts starts one bundled server per direction and writes their URLs here.
const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const LANGS = [
  {lang: 'ar' as const, url: servers.rtl, tab: /إدارة الأعضاء/, search: 'بحث شامل عن الأعضاء'},
  {lang: 'en' as const, url: servers.ltr, tab: /Member management/, search: 'Search all members'},
];

async function openConsole(page: Page, cfg: (typeof LANGS)[number]) {
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), cfg.lang);
  await page.goto(`${cfg.url}?members=30`);
  // Below the shell breakpoint the nav lives in an off-canvas drawer.
  if (page.viewportSize()!.width < 900) {
    await page.getByRole('button', {name: /Open menu|فتح القائمة/}).first().click();
    await page.waitForTimeout(250);
  }
  await page.getByRole('button', {name: cfg.tab}).first().click();
  await page.locator('#console-members-table').waitFor();
}

for (const cfg of LANGS) {
  test(`first row stays clickable under the pinned header (${cfg.lang})`, async ({page}) => {
    await page.setViewportSize({width: 1280, height: 900});
    await openConsole(page, cfg);
    await page.locator(`input[aria-label="${cfg.search}"]`).first().fill('Test member');
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(150);

    const m = await page.evaluate(() => {
      const table = document.querySelector('#console-members-table table');
      if (!table) return {error: 'no table'};
      const th = table.querySelector('th');
      if (!th) return {error: 'no header cell'};
      const thr = th.getBoundingClientRect();
      const rows = [...table.querySelectorAll('tbody tr')];
      const first = rows
        .map((r) => ({r, rect: r.getBoundingClientRect()}))
        .filter((o) => o.rect.bottom > thr.bottom + 2 && o.rect.top < window.innerHeight)
        .sort((a, b) => a.rect.top - b.rect.top)[0];
      if (!first) return {error: 'no row below the header'};
      const cell = first.r.querySelector('td');
      const q = cell.getBoundingClientRect();
      const x = q.left + Math.min(40, q.width / 2);
      const y = Math.max(q.top + 6, thr.bottom + 10);
      const top = document.elementFromPoint(x, y);
      const btn = first.r.querySelector('button');
      let buttonHit: boolean | null = null;
      if (btn) {
        const b = btn.getBoundingClientRect();
        const bt = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        buttonHit = Boolean(bt && (bt === btn || btn.contains(bt)));
      }
      return {
        scrollY: window.scrollY,
        headerTop: Math.round(thr.top),
        rowTop: Math.round(q.top),
        point: [Math.round(x), Math.round(y)],
        insideRow: Boolean(top && top.closest('tbody tr') === first.r),
        topTag: top?.tagName ?? null,
        topClass: String(top?.className ?? '').slice(0, 48),
        // Named so a failure says what is actually on top, not only that it is not the row:
        // a tag and an empty class cost a whole run to guess at (2026-12-17).
        topText: String(top?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
        topInHeader: Boolean(top && top.closest('thead')),
        topRowIndex: top ? [...document.querySelectorAll('#console-members-table tbody tr')].indexOf(top.closest('tbody tr') as HTMLTableRowElement) : -1,
        buttonHit,
      };
    });

    expect(m.error, JSON.stringify(m)).toBeUndefined();
    // The header still pins under the app bar, which is what the #565 scroll fix bought.
    expect(m.headerTop).toBeGreaterThan(60);
    // Nothing paints over the first row that slid under the header.
    expect(m.insideRow, JSON.stringify(m)).toBe(true);
    // And the row's own action stays clickable.
    expect(m.buttonHit, JSON.stringify(m)).toBe(true);
  });

  test(`the assistant entry sits in the bar, never over a row action (${cfg.lang})`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await openConsole(page, cfg);
    await page.waitForTimeout(200);

    // 19 December (the owner's call): the workspace draws no floating launcher, so the old
    // "the launcher never covers a row" measurement would now be measuring the top bar itself.
    // What has to stay true is the thing that made the old rule matter: the assistant must not
    // float over the table, and a row's own action must stay reachable.
    const m = await page.evaluate(async () => {
      const entry = document.querySelector('.assistant-topbar-button') as HTMLElement | null;
      if (!entry) return {error: 'no assistant entry in the bar'};
      const header = entry.closest('header');
      if (!header) return {error: 'the assistant entry is not inside the header'};
      const hr = header.getBoundingClientRect();
      const er = entry.getBoundingClientRect();
      const insideBar = er.top >= hr.top - 1 && er.bottom <= hr.bottom + 1;
      const floating = getComputedStyle(entry).position === 'fixed';

      const table = document.querySelector('#console-members-table table');
      if (!table) return {error: 'no table'};
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, Math.round(max * 0.35));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const btn = [...table.querySelectorAll('tbody button')].find((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.top > hr.bottom + 4 && r.bottom < window.innerHeight - 40;
      });
      let tappable: boolean | null = null;
      if (btn) {
        const r = btn.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + 20, r.top + r.height / 2);
        tappable = Boolean(hit && (hit === btn || btn.contains(hit)));
      }
      return {insideBar, floating, tappable};
    });

    expect(m.error, JSON.stringify(m)).toBeUndefined();
    expect(m.floating, 'the assistant entry does not float over the page').toBe(false);
    expect(m.insideBar, 'the assistant entry is drawn inside the header band').toBe(true);
    expect(m.tappable, 'a row action below the header is still reachable').toBe(true);
  });
}
