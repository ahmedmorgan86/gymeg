// The member profile panel shows the card history in a table. Three defects were
// reported from a real screen and are pinned here against a synthetic club:
// the page-level sticky header pinned inside the panel (rows showed above it), the
// wrapper clipped the table horizontally so the action column could not be reached,
// and the row text sat at the muted grey on the panel surface, which reads washed
// out. The panel is driven at 1280x900 in Arabic and English, dark and light.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, url: servers.rtl, tab: /إدارة الأعضاء/, details: /عرض التفاصيل/, cards: /الكروت والباركود/, head: /الموظف والسبب/},
  {lang: 'en' as const, url: servers.ltr, tab: /Member management/, details: /View details/, cards: /Cards & Barcode/, head: /Employee and reason/},
];

async function openCards(page: Page, c: (typeof CASES)[number], theme: string) {
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
  await page.goto(`${c.url}?members=1&cards=1&theme=${theme}`);
  await page.waitForTimeout(600);
  await page.getByRole('button', {name: c.tab}).first().click();
  await page.locator('#console-members-table').waitFor();
  await page.getByRole('button', {name: c.details}).first().click();
  await page.waitForTimeout(600);
  await page.getByRole('button', {name: c.cards}).first().click();
  await page.waitForTimeout(600);
}

for (const c of CASES) {
  for (const theme of ['pushtorq-dark', 'pushtorq-light']) {
    test(`card history panel geometry and contrast (${c.lang} ${theme})`, async ({page}) => {
      await page.setViewportSize({width: 1280, height: 900});
      await openCards(page, c, theme);

      const m = await page.evaluate((head: string) => {
        const table = [...document.querySelectorAll('table')].find((t) => new RegExp(head).test(t.innerText));
        if (!table) return {error: 'no card history table'};
        const wrap = table.closest('[role=region]') || table.parentElement;
        const th = table.querySelector('thead th');
        const row = table.querySelector('tbody tr');
        const td = table.querySelector('tbody td');
        const lum = (c: string) => {
          const p = c.match(/[0-9.]+/g)!.slice(0, 3).map(Number).map((v) => {
            v /= 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
        };
        let el: Element | null = td;
        let bg = 'rgba(0, 0, 0, 0)';
        while (el && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
          bg = getComputedStyle(el).backgroundColor;
          el = el.parentElement;
        }
        const a = lum(getComputedStyle(td).color);
        const b = lum(bg);
        return {
          headerTop: Math.round(th.getBoundingClientRect().top),
          firstRowTop: Math.round(row.getBoundingClientRect().top),
          headerPosition: getComputedStyle(th).position,
          overflowX: getComputedStyle(wrap).overflowX,
          tableWidth: wrap.scrollWidth,
          panelWidth: wrap.clientWidth,
          contrast: +(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)),
          rowText: getComputedStyle(td).color,
          background: bg,
        };
      }, c.head.source);

      expect(m.error, JSON.stringify(m)).toBeUndefined();
      // The heading row sits at the top of its own table: no row is drawn above it.
      expect(m.headerTop, JSON.stringify(m)).toBeLessThanOrEqual(m.firstRowTop);
      // A table wider than the panel keeps its far column reachable by scrolling.
      if (m.tableWidth > m.panelWidth) expect(['auto', 'scroll'], JSON.stringify(m)).toContain(m.overflowX);
      // Row text is readable in both appearances.
      expect(m.contrast, JSON.stringify(m)).toBeGreaterThanOrEqual(4.5);
    });
  }
}
