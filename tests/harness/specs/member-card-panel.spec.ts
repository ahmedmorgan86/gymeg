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
  {lang: 'ar' as const, url: servers.rtl, tab: /إدارة الأعضاء/, details: /عرض التفاصيل/, cards: /الكروت والباركود/, head: /الموظف والسبب/, search: /الاسم أو الهاتف/},
  {lang: 'en' as const, url: servers.ltr, tab: /Member management/, details: /View details/, cards: /Cards & Barcode/, head: /Employee and reason/, search: /Name or phone/},
];

async function openCards(page: Page, c: (typeof CASES)[number], theme: string, name?: string) {
  await page.addInitScript((l) => localStorage.setItem('gymos.language', l), c.lang);
  await page.goto(`${c.url}?members=1&cards=1&theme=${theme}${name ? '&name=' + encodeURIComponent(name) : ''}`);
  await page.waitForTimeout(600);
  await page.getByRole('button', {name: c.tab}).first().click();
  await page.locator('#console-members-table').waitFor();
  // The table sorts by the displayed name, so the first row is a different person in each language. Filter
  // to the member we mean instead of trusting the sort order (2026-12-17: in English the first row was a
  // member with no card history at all).
  if (name) {
    // The console's search field, by its placeholder: the input is not inside the table container, which is
    // what a selector inside it timed out on (2026-12-17).
    const search = page.getByPlaceholder(c.search);
    await search.fill(name);
    await page.waitForTimeout(600);
  }
  await page.getByRole('button', {name: c.details}).first().click();
  await page.waitForTimeout(600);
  await page.getByRole('button', {name: c.cards}).first().click();
  await page.waitForTimeout(600);
}

for (const c of CASES) {
  for (const theme of ['pushtorq-dark', 'pushtorq-light']) {
    test(`card history panel geometry and contrast (${c.lang} ${theme})`, async ({page}) => {
      await page.setViewportSize({width: 1280, height: 900});
      // Open a member who has card history, not whoever sorts first: the table sorts by the displayed
      // name, so the first row is a different person in Arabic and in English, and in English it was a
      // member with no cards at all ("no card history table", 2026-12-17).
      await openCards(page, c, theme, c.lang === 'ar' ? 'دينا حسن حسين عبد الرحمن التجريبية' : 'Dina Hassan Hussein Abdelrahman AlTajribeya');

      const m = await page.evaluate((head: string) => {
        // The heading cell wraps to three lines at this width ("EMPLOYEE / AND / REASON"), so the
        // table's innerText carries newlines inside the phrase and a plain space-separated match
        // reported "no card history table" on a panel that was showing one (2026-12-17, harness
        // screenshot). Match on the words, not on where the line breaks fell.
        const flat = (v: string) => v.replace(/\s+/g, ' ').trim();
        const re = new RegExp(head.replace(/ /g, '\\s+'), 'i');
        const table = [...document.querySelectorAll('table')].find((t) => re.test(flat(t.innerText)));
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
      // The table fits the panel: the action column is fully visible, no clipped edge.
      expect(m.tableWidth, JSON.stringify(m)).toBeLessThanOrEqual(m.panelWidth);
      // Row text is readable in both appearances.
      expect(m.contrast, JSON.stringify(m)).toBeGreaterThanOrEqual(4.5);
    });
  }
}

// A long member name used to be cut to one line on the card preview (140px box,
// 229-275px of text). Two lines with a clamp show the whole name without pushing
// the expiry line off the card.
for (const c of CASES) {
  test(`card preview shows a long name (${c.lang})`, async ({page}) => {
    await page.setViewportSize({width: 1280, height: 900});
    await openCards(page, c, 'pushtorq-dark', c.lang === 'ar' ? 'دينا حسن حسين عبد الرحمن التجريبية' : 'Dina Hassan Hussein Abdelrahman AlTajribeya');
    const m = await page.evaluate(() => {
      const h = [...document.querySelectorAll('h3')].find((e) => e.closest('.pass-identity')) as HTMLElement | null;
      if (!h) return {error: 'no card name'};
      const cs = getComputedStyle(h);
      const line = parseFloat(cs.lineHeight) || 20;
      const card = h.closest('.pass-body') as HTMLElement | null;
      return {
        clipped: h.scrollWidth > h.clientWidth + 1,
        lines: Math.round(h.getBoundingClientRect().height / line),
        expiryVisible: Boolean(card && [...card.querySelectorAll('p')].some((p) => p.getBoundingClientRect().height > 0)),
      };
    });
    expect(m.error, JSON.stringify(m)).toBeUndefined();
    expect(m.clipped, JSON.stringify(m)).toBe(false);
    expect(m.lines, JSON.stringify(m)).toBeLessThanOrEqual(2);
    expect(m.expiryVisible, JSON.stringify(m)).toBe(true);
  });
}

// The card carries the club's own mark first. With no uploaded club logo the club
// name is the primary mark (not the GymEG app icon), and the app logo stays on the
// card as a small badge.
for (const c of CASES) {
  test(`card header marks the club, app logo stays small (${c.lang})`, async ({page}) => {
    await page.setViewportSize({width: 1280, height: 900});
    await openCards(page, c, 'pushtorq-light');
    const m = await page.evaluate(() => {
      const card = document.querySelector('[role=dialog] .attendance-card');
      if (!card) return {error: 'no card'};
      const head = card.querySelector('.pass-header')!;
      const mark = head.querySelector('.pass-app-mark') as HTMLElement | null;
      const club = head.querySelector('b') as HTMLElement | null;
      const logoImg = head.querySelector('.pass-logo-frame img') as HTMLImageElement | null;
      return {
        hasLogoFrame: Boolean(head.querySelector('.pass-logo-frame')),
        primaryIsClubName: Boolean(club && club.classList.contains('pass-club-primary')),
        clubFont: club ? parseFloat(getComputedStyle(club).fontSize) : 0,
        appMark: mark ? {w: mark.getBoundingClientRect().width, h: mark.getBoundingClientRect().height} : null,
        appMarkAlt: mark ? mark.querySelector('img')?.getAttribute('alt') ?? '' : '',
        appIconInLogoSlot: logoImg ? /icon-192/.test(logoImg.getAttribute('src') ?? '') : false,
      };
    });
    expect(m.error, JSON.stringify(m)).toBeUndefined();
    expect(m.hasLogoFrame, JSON.stringify(m)).toBe(false);
    expect(m.primaryIsClubName, JSON.stringify(m)).toBe(true);
    expect(m.appIconInLogoSlot, JSON.stringify(m)).toBe(false);
    expect(m.clubFont, JSON.stringify(m)).toBeGreaterThan(13);
    expect(m.appMark, JSON.stringify(m)).not.toBeNull();
    expect(m.appMark!.w, JSON.stringify(m)).toBeLessThan(30);
    expect(m.appMark!.w, JSON.stringify(m)).toBeGreaterThan(14);
    expect(m.appMarkAlt, JSON.stringify(m)).toBe('GymEG');
  });
}
