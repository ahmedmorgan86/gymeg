// The phone top bar packs every control into one 48px row. When a control's touch area
// reaches outside its own box (a ::after with a negative inset) or its box slides under a
// neighbour, the wrong control takes the tap: at 390px the menu button was covered by the
// search button, and at 360px the row ran off the screen. This spec measures the real bar
// at both widths, in Arabic and English: every control is at least 44x44, no two boxes
// overlap, and the topmost element at each control's centre belongs to that control.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

// global-setup.ts starts one bundled server per direction and writes their URLs here.
const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

type BarReport = {
  error?: string;
  count: number;
  overlaps: string[];
  small: string[];
  misHit: string[];
};

const WIDTHS = [390, 360];
const LANGS = [
  {lang: 'ar' as const, url: servers.rtl},
  {lang: 'en' as const, url: servers.ltr},
];

async function measure(page: Page): Promise<BarReport> {
  return page.evaluate(() => {
    const bar = document.querySelector('header.topbar');
    if (!bar) return {error: 'no top bar', count: 0, overlaps: [], small: [], misHit: []};
    const nodes = ([...bar.querySelectorAll('button, select, a, .user-avatar')] as HTMLElement[]).filter(
      (n) => n.offsetParent !== null && getComputedStyle(n).display !== 'none'
    );
    const boxes = nodes.map((n) => ({el: n, r: n.getBoundingClientRect()}));
    const label = (n: HTMLElement) => (n.className || n.tagName).toString().trim().replace(/\s+/g, '.');
    const overlaps: string[] = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
          overlaps.push(`${label(boxes[i].el)} <> ${label(boxes[j].el)}`);
        }
      }
    }
    const small: string[] = [];
    const misHit: string[] = [];
    for (const {el, r} of boxes) {
      if (r.width < 43.5 || r.height < 43.5) small.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (r.width <= 0 || r.height <= 0) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y) as HTMLElement | null;
      // The hit may land on the control or on something it draws inside itself (an icon, a badge).
      if (!top || !(top === el || el.contains(top))) {
        misHit.push(`${label(el)} -> ${top ? label(top) : 'nothing'}`);
      }
    }
    return {count: boxes.length, overlaps, small, misHit};
  });
}

for (const cfg of LANGS) {
  for (const width of WIDTHS) {
    test(`every top bar control takes its own tap at ${width}px (${cfg.lang})`, async ({page}) => {
      await page.addInitScript((l) => localStorage.setItem('gymos.language', l), cfg.lang);
      await page.setViewportSize({width, height: 800});
      await page.goto(cfg.url);
      await page.locator('header.topbar').waitFor();
      await page.waitForTimeout(250);
      const report = await measure(page);
      expect(report.error).toBeUndefined();
      expect(report.count).toBeGreaterThan(4);
      expect(report.small, `controls smaller than 44px: ${report.small.join(', ')}`).toEqual([]);
      expect(report.overlaps, `overlapping touch areas: ${report.overlaps.join(', ')}`).toEqual([]);
      expect(report.misHit, `controls whose centre hits another control: ${report.misHit.join(', ')}`).toEqual([]);
    });
  }
}
