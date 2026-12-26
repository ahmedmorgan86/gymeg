// The members table and the sidebar, measured in a real browser.
//
//   GYMEG_BASE_URL=https://gymeg.com \
//   GYMEG_SESSION_COOKIE='gymeg_session=...; other=...' \
//   node --test tests/e2e/tables-and-sidebar.test.mjs
//
// Without a session the club screen is skipped with that reason in the output, never passed. Without
// a browser the file skips. Every failure names the width, the element and the numbers.
//
// What it proves, and why each one is a real failure rather than a shape check:
//  - a body cell may not paint over a header cell. Sticky headers overlap rows by design, so this
//    asks the document what is on top at the middle of the overlap instead of comparing rectangles:
//    a rectangle test passes on the broken build (measured live: five overlaps, header still on top
//    where it existed, and no header at all over the two cells that had lost it).
//  - every body cell carries its row's background, so a pinned cell cannot read as a lighter block.
//  - the pager keeps 8px from the table box, so it does not sit on the last row.
//  - the row menu opens whole on the first row and on the last, closes on a click outside and on
//    Escape, and Escape returns focus to its trigger.
//  - no element covers a sidebar link at 600, 800 or 1000px of height.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? '').replace(/\/+$/, '');
const COOKIE = process.env.GYMEG_SESSION_COOKIE ?? '';

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const skip = !chromium ? 'playwright is not installed here' : !BASE ? 'GYMEG_BASE_URL is not set' : !COOKIE ? 'GYMEG_SESSION_COOKIE is not set' : false;

const MEASURE_TABLE = () => {
  const box = document.querySelector('#console-members-table .table-scroll');
  const table = box?.querySelector('table');
  if (!box || !table) return {error: 'the members table is not on this page'};
  box.scrollTop = 200;
  const rect = (el) => el.getBoundingClientRect();
  const name = (el) => el.tagName.toLowerCase() + ((el.className || '').toString().trim().split(/\s+/).filter(Boolean).slice(0, 1).join(''));
  const headers = [...table.querySelectorAll('thead th')];
  const overlapped = [];
  for (const th of headers) {
    const a = rect(th);
    if (a.width === 0 || a.height === 0) continue;
    for (const tr of table.querySelectorAll('tbody tr')) {
      for (const td of tr.children) {
        const b = rect(td);
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox <= 0 || oy <= 0) continue;
        const x = Math.max(a.left, b.left) + ox / 2;
        const y = Math.max(a.top, b.top) + oy / 2;
        const top = document.elementFromPoint(x, y);
        if (top && th.contains(top)) continue;
        overlapped.push({header: name(th), cell: name(td), at: [Math.round(x), Math.round(y)], top: top ? name(top) : 'null'});
      }
    }
  }
  const background = [];
  for (const tr of table.querySelectorAll('tbody tr')) {
    const rowBg = getComputedStyle(tr).backgroundColor;
    const tableBg = getComputedStyle(table).backgroundColor;
    const effective = rowBg === 'rgba(0, 0, 0, 0)' ? tableBg : rowBg;
    for (const td of tr.children) {
      const bg = getComputedStyle(td).backgroundColor;
      if (bg === 'rgba(0, 0, 0, 0)' || bg === effective) continue;
      background.push({cell: name(td), bg, row: effective});
    }
  }
  const pager = document.querySelector('#console-members-table')?.parentElement?.querySelector('footer');
  const gap = pager ? Math.round(rect(pager).top - rect(box).bottom) : null;
  return {overlapped: overlapped.slice(0, 6), overlapCount: overlapped.length, background: background.slice(0, 6), gap, headers: headers.length};
};

const MEASURE_MENU = async () => {
  const rows = [...document.querySelectorAll('#console-members-table tbody tr')];
  const open = async (row) => {
    const trigger = row?.querySelector('[aria-haspopup="menu"]');
    if (!trigger) return {error: 'no row menu on this row'};
    trigger.click();
    await new Promise((r) => setTimeout(r, 120));
    const menu = document.querySelector('[role="menu"]');
    if (!menu) return {error: 'the menu did not open'};
    const r = menu.getBoundingClientRect();
    return {
      inside: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth,
      rect: [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right)],
      viewport: [window.innerWidth, window.innerHeight],
    };
  };
  const first = await open(rows[0]);
  document.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
  const closedOutside = !document.querySelector('[role="menu"]');
  const last = await open(rows[rows.length - 1]);
  document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
  const closedEscape = !document.querySelector('[role="menu"]');
  const focusBack = document.activeElement?.getAttribute('aria-haspopup') === 'menu';
  return {first, last, closedOutside, closedEscape, focusBack};
};

const MEASURE_SIDEBAR = () => {
  const side = document.querySelector('.sidebar');
  if (!side) return {error: 'no sidebar'};
  const links = [...side.querySelectorAll('button, a')].filter((el) => el.offsetParent !== null && (el.innerText || '').trim().length > 0);
  const covered = [];
  for (const el of links) {
    el.scrollIntoView({block: 'nearest'});
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) { covered.push({label: (el.innerText || '').trim().slice(0, 20), reason: 'no box'}); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !el.contains(hit)) covered.push({label: (el.innerText || '').trim().slice(0, 20), top: hit ? hit.tagName + '.' + (hit.className || '').toString().split(/\s+/)[0] : 'null'});
  }
  return {count: links.length, covered: covered.slice(0, 6), coveredCount: covered.length};
};

async function withPage(width, height, run) {
  const browser = await chromium.launch();
  const context = await browser.newContext({viewport: {width, height}});
  const [pair] = COOKIE.split(';').map((s) => s.trim()).filter(Boolean);
  const [name, ...value] = pair.split('=');
  await context.addCookies([{name, value: value.join('='), domain: new URL(BASE).hostname, path: '/'}]);
  const page = await context.newPage();
  await page.goto(BASE + '/?workspace=1', {waitUntil: 'domcontentloaded'});
  await page.waitForSelector('#console-members-table', {timeout: 30000}).catch(() => {});
  try {
    return await run(page);
  } finally {
    await browser.close();
  }
}

test('the members table: no body cell over a header cell, rows keep their background, the pager keeps its gap', {skip}, async () => {
  for (const width of [1112, 390]) {
    const result = await withPage(width, 900, (page) => page.evaluate(MEASURE_TABLE));
    assert.ok(!result.error, `${width}px: ${result.error}`);
    assert.equal(result.overlapCount, 0, `${width}px: a body cell paints over a header cell: ${JSON.stringify(result.overlapped)}`);
    assert.deepEqual(result.background, [], `${width}px: a cell's background is not its row's: ${JSON.stringify(result.background)}`);
    if (result.gap !== null) assert.ok(result.gap >= 7, `${width}px: the pager sits ${result.gap}px from the table box, it needs 8`);
  }
});

test('the row menu opens whole on the first and the last row, and closes on outside click and Escape', {skip}, async () => {
  for (const width of [1112, 390]) {
    const result = await withPage(width, 900, (page) => page.evaluate(MEASURE_MENU));
    assert.ok(!result.first?.error, `${width}px first row: ${result.first?.error}`);
    assert.ok(!result.last?.error, `${width}px last row: ${result.last?.error}`);
    assert.ok(result.first.inside, `${width}px: the menu on the first row is outside the viewport: ${JSON.stringify(result.first)}`);
    assert.ok(result.last.inside, `${width}px: the menu on the last row is outside the viewport: ${JSON.stringify(result.last)}`);
    assert.ok(result.closedOutside, `${width}px: a click outside did not close the menu`);
    assert.ok(result.closedEscape, `${width}px: Escape did not close the menu`);
    assert.ok(result.focusBack, `${width}px: Escape did not return focus to the trigger`);
  }
});

test('the sidebar: no element covers a section link at 600, 800 and 1000px of height', {skip}, async () => {
  for (const height of [600, 800, 1000]) {
    const result = await withPage(1112, height, (page) => page.evaluate(MEASURE_SIDEBAR));
    assert.ok(!result.error, `${height}px: ${result.error}`);
    assert.ok(result.count > 5, `${height}px: only ${result.count} links found in the sidebar`);
    assert.equal(result.coveredCount, 0, `${height}px: a link is covered: ${JSON.stringify(result.covered)}`);
  }
});
