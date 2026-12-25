// Table and layout geometry, measured in a real browser, for every screen that holds a table.
//
//   GYMEG_BASE_URL=https://gymeg.com \
//   GYMEG_SESSION_COOKIE='gymeg_session=...; other=...' \
//   node --test tests/e2e/table-geometry.test.mjs
//
// Without a session cookie the club screens are skipped with that reason in the output, not
// silently passed. Without a browser the whole file skips.
//
// Each failure names the page, the width, the theme, the selector and the numbers, because a
// message like "layout broken" is what let the 25 December defects reach a customer's screen.

import {test} from 'node:test';
import assert from 'node:assert/strict';

// Run it against a server you can reach: a local `next start`, a preview, or production when the
// machine is not behind a bot filter. A 403 on the document is reported as "the page did not
// load", never as a layout failure, so a blocked runner cannot be mistaken for a broken table.
const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const COOKIE = process.env.GYMEG_SESSION_COOKIE ?? '';
const ONLY = process.env.GYMEG_E2E_ONLY ?? '';
const WIDTHS = (process.env.GYMEG_E2E_WIDTHS ?? '390,768,1112,1280,1920').split(',').map((w) => Number(w.trim())).filter(Boolean);
const THEMES = (process.env.GYMEG_E2E_THEMES ?? 'light,dark').split(',').map((t) => t.trim()).filter(Boolean);

const PUBLIC_PAGES = [
  {name: 'الموقع — الرئيسية', path: '/', ar: true},
  {name: 'الموقع — English', path: '/?lang=en', ar: false},
  {name: 'الباقات', path: '/pricing', ar: true},
  {name: 'الأسئلة', path: '/faq', ar: true},
];

// The club screens that hold a table. They need a session; without one the test says so.
const CLUB_PAGES = [
  {name: 'إدارة الأعضاء', path: '/'},
  {name: 'الحضور', path: '/'},
  {name: 'التحصيل', path: '/'},
  {name: 'التقارير', path: '/'},
  {name: 'الموظفون', path: '/'},
  {name: 'المتجر', path: '/'},
  {name: 'سجل النشاط', path: '/'},
  {name: 'الفروع', path: '/'},
];

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const skip = chromium ? false : 'playwright is not installed here';

// One measurement pass, run inside the page. Everything it reports is a number or a selector.
const MEASURE = () => {
  const label = (el) => {
    if (!el) return 'null';
    const cls = (el.className || '').toString().trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (el.id ? '#' + el.id : '');
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return {top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height)};
  };
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const overlap = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  };

  const out = {tables: 0, alerts: [], overlap: [], headerBackground: [], deadSpace: [], clipped: [], stickyAfterActions: [], brokenImage: [], lowContrast: []};

  for (const table of document.querySelectorAll('table')) {
    if (!visible(table)) continue;
    out.tables++;
    const thead = table.querySelector('thead');
    if (!thead) continue;
    const theadRect = rect(thead);

    // 1. anything sticky or fixed that paints over the header, other than the header itself
    for (const el of document.querySelectorAll('body *')) {
      if (!visible(el)) continue;
      if (thead.contains(el)) continue;
      const s = getComputedStyle(el);
      if (s.position !== 'sticky' && s.position !== 'fixed') continue;
      const area = overlap(rect(el), theadRect);
      if (area > 0) out.overlap.push({element: label(el), position: s.position, zIndex: s.zIndex, area});
    }

    // 2. every header cell paints the same background as the first one
    const headCells = [...thead.querySelectorAll('th')];
    if (headCells.length > 1) {
      const first = getComputedStyle(headCells[0]).backgroundColor;
      for (const cell of headCells.slice(1)) {
        const bg = getComputedStyle(cell).backgroundColor;
        if (bg !== first) out.headerBackground.push({cell: label(cell), text: (cell.textContent || '').trim().slice(0, 24), background: bg, firstBackground: first});
      }
    }

    // 3. dead space: a band between the table's card top and the header with nothing visible in it
    const card = table.closest('section, .card') || table.parentElement;
    if (card) {
      const cardTop = rect(card).top;
      const band = {from: cardTop, to: theadRect.top};
      const height = band.to - band.from;
      if (height > 24) {
        const inside = [...card.querySelectorAll('*')].some((el) => {
          if (el === table || table.contains(el) || el.contains(table)) return false;
          if (!visible(el)) return false;
          if (!(el.textContent || '').trim() && !['IMG', 'INPUT', 'BUTTON', 'SELECT', 'SVG'].includes(el.tagName)) return false;
          const r = rect(el);
          return r.top >= band.from && r.bottom <= band.to && r.height > 0;
        });
        if (!inside) out.deadSpace.push({card: label(card), height, cardTop: band.from, theadTop: band.to});
      }
    }

    // 4. a short value that is cut off inside its own box
    for (const cell of table.querySelectorAll('td, th')) {
      if (!visible(cell)) continue;
      const text = (cell.textContent || '').trim();
      if (!text || text.length > 40) continue;
      if (cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1) {
        out.clipped.push({cell: label(cell), text: text.slice(0, 24), scrollWidth: cell.scrollWidth, clientWidth: cell.clientWidth, scrollHeight: cell.scrollHeight, clientHeight: cell.clientHeight});
      }
    }

    // 5. a pinned column that comes after the actions column
    const cells = headCells.length ? headCells : [...table.querySelectorAll('tbody tr:first-child td')];
    const actionsAt = cells.findIndex((c) => /إجراءات|Actions/.test(c.textContent || ''));
    if (actionsAt >= 0) {
      cells.forEach((cell, index) => {
        if (index <= actionsAt) return;
        if (getComputedStyle(cell).position === 'sticky') out.stickyAfterActions.push({cell: label(cell), index, actionsAt});
      });
    }
  }

  // 8. two different alerts on the same screen: one of them is not the reason
  const alerts = [...document.querySelectorAll('[role="alert"]')]
    .filter(visible)
    .map((el) => (el.textContent || '').trim())
    .filter(Boolean);
  const distinct = [...new Set(alerts)];
  if (distinct.length > 1) out.alerts = distinct;

  // 6. an image that never decoded
  for (const img of document.querySelectorAll('img')) {
    if (!visible(img)) continue;
    if (img.naturalWidth === 0 || !img.currentSrc) out.brokenImage.push({src: (img.currentSrc || img.getAttribute('src') || '').slice(0, 80), alt: (img.alt || '').slice(0, 40)});
  }

  // 7. text under 4.5:1 against the nearest painted background
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = '1'] = m[1].split(',').map((v) => Number(v.trim()));
    return {r, g, b, a};
  };
  const lum = ({r, g, b}) => {
    const f = (v) => {v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);};
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);};
  const painted = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.5) return bg;
      node = node.parentElement;
    }
    return {r: 255, g: 255, b: 255, a: 1};
  };
  for (const el of document.querySelectorAll('p, span, small, b, td, th, h1, h2, h3, button, a, label')) {
    if (!visible(el)) continue;
    const text = (el.textContent || '').trim();
    if (!text || el.children.length) continue;
    const fg = parse(getComputedStyle(el).color);
    if (!fg || fg.a < 0.5) continue;
    const bg = painted(el);
    const r = ratio(fg, bg);
    const size = Number(getComputedStyle(el).fontSize.replace('px', ''));
    const large = size >= 24 || (size >= 18.66 && Number(getComputedStyle(el).fontWeight) >= 700);
    const floor = large ? 3 : 4.5;
    if (r < floor) out.lowContrast.push({element: label(el), text: text.slice(0, 24), ratio: Math.round(r * 100) / 100, floor, color: getComputedStyle(el).color, background: `rgb(${bg.r}, ${bg.g}, ${bg.b})`});
  }

  return out;
};

// The sticky bar that covered the member table on 25 December only overlapped once the page was
// scrolled, so overlap is measured a second time with the header at the top of the viewport.
const MEASURE_OVERLAP = () => {
  const label = (el) => {
    const cls = (el.className || '').toString().trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  };
  const rect = (el) => el.getBoundingClientRect();
  const out = [];
  for (const table of document.querySelectorAll('table')) {
    const thead = table.querySelector('thead');
    if (!thead) continue;
    const t = rect(thead);
    for (const el of document.querySelectorAll('body *')) {
      if (thead.contains(el)) continue;
      const s = getComputedStyle(el);
      if (s.position !== 'sticky' && s.position !== 'fixed') continue;
      const r = rect(el);
      if (r.width === 0 || r.height === 0) continue;
      const w = Math.min(t.right, r.right) - Math.max(t.left, r.left);
      const h = Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top);
      if (w > 0 && h > 0) out.push({element: label(el), position: s.position, zIndex: s.zIndex, area: Math.round(w * h)});
    }
  }
  return out;
};

const problems = (page, width, theme, m) => {
  const lines = [];
  for (const o of m.overlap) lines.push(`${page} @${width} ${theme}: ${o.element} (${o.position}, z-index ${o.zIndex}) paints over the table header — ${o.area}px²`);
  for (const o of m.headerBackground) lines.push(`${page} @${width} ${theme}: header cell ${o.cell} «${o.text}» has background ${o.background}, the first cell has ${o.firstBackground}`);
  for (const o of m.deadSpace) lines.push(`${page} @${width} ${theme}: ${o.height}px of empty space between the card top (${o.cardTop}) and the table header (${o.theadTop}) in ${o.card} — limit 24`);
  for (const o of m.clipped) lines.push(`${page} @${width} ${theme}: ${o.cell} «${o.text}» is cut off — ${o.scrollWidth}x${o.scrollHeight} inside ${o.clientWidth}x${o.clientHeight}`);
  for (const o of m.stickyAfterActions) lines.push(`${page} @${width} ${theme}: ${o.cell} is sticky at column ${o.index}, after the actions column at ${o.actionsAt}`);
  for (const o of m.alerts) lines.push(`${page} @${width} ${theme}: ${m.alerts.length} different alerts are on screen at once — ${m.alerts.map((a) => `«${a.slice(0, 80)}»`).join(' | ')}. Only one of them can be the reason.`);
  for (const o of m.brokenImage) lines.push(`${page} @${width} ${theme}: image did not decode — ${o.src} (alt «${o.alt}»)`);
  for (const o of m.lowContrast) lines.push(`${page} @${width} ${theme}: ${o.element} «${o.text}» is ${o.ratio}:1, needs ${o.floor} — ${o.color} on ${o.background}`);
  return lines;
};

const run = async (pages) => {
  const browser = await chromium.launch();
  const found = [];
  try {
    const context = await browser.newContext();
    if (COOKIE) {
      const cookies = COOKIE.split(';').map((pair) => {
        const [name, ...rest] = pair.trim().split('=');
        return {name, value: rest.join('='), domain: new URL(BASE).hostname, path: '/'};
      }).filter((c) => c.name && c.value);
      if (cookies.length) await context.addCookies(cookies);
    }
    for (const page of pages) {
      for (const width of WIDTHS) {
        for (const theme of THEMES) {
          const tab = await context.newPage();
          const noise = [];
          tab.on('console', (msg) => {if (msg.type() === 'error') noise.push(`console: ${msg.text().slice(0, 120)}`);});
          tab.on('pageerror', (err) => noise.push(`pageerror: ${String(err).slice(0, 120)}`));
          tab.on('response', (res) => {if (res.status() >= 400) noise.push(`${res.status()} ${res.url().slice(0, 100)}`);});
          await tab.setViewportSize({width, height: 900});
          const response = await tab.goto(BASE + page.path, {waitUntil: 'domcontentloaded', timeout: 60000});
          if (!response || response.status() >= 400) {
            found.push(`${page.name} @${width} ${theme}: the page did not load — HTTP ${response ? response.status() : 'no response'} from ${BASE}${page.path}. This is the runner or the server, not the layout.`);
            await tab.close();
            continue;
          }
          await tab.evaluate((t) => {document.documentElement.dataset.theme = t; document.documentElement.dataset.colorMode = t;}, theme);
          await tab.waitForTimeout(600);
          const measured = await tab.evaluate(MEASURE);
          const scrolled = await tab.evaluate(() => {
            const table = document.querySelector('table');
            if (!table) return [];
            const r = table.getBoundingClientRect();
            window.scrollTo(0, window.scrollY + r.top - 40);
            return null;
          }).then(async (v) => { await tab.waitForTimeout(200); return v === null ? tab.evaluate(MEASURE_OVERLAP) : []; });
          for (const o of scrolled) {
            if (!measured.overlap.some((x) => x.element === o.element)) measured.overlap.push({...o, note: 'while scrolled'});
          }
          const lines = problems(page.name, width, theme, measured);
          for (const line of noise) lines.push(`${page.name} @${width} ${theme}: ${line}`);
          found.push(...lines);
          await tab.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  return found;
};

test('every table screen keeps its header readable, its columns inside the box and its text legible', {skip}, async () => {
  let pages = [...PUBLIC_PAGES];
  const notMeasured = [];
  if (COOKIE) pages.push(...CLUB_PAGES);
  else for (const page of CLUB_PAGES) notMeasured.push(`${page.name} (${page.path}) — no GYMEG_SESSION_COOKIE, so the club screens were not measured`);
  if (ONLY) {
    const kept = pages.filter((p) => p.name.includes(ONLY) || p.path.includes(ONLY));
    for (const page of pages) if (!kept.includes(page)) notMeasured.push(`${page.name} (${page.path}) — filtered out by GYMEG_E2E_ONLY=${ONLY}`);
    pages = kept;
  }
  for (const line of notMeasured) console.log(`NOT MEASURED: ${line}`);
  const found = await run(pages);
  const scope = COOKIE ? 'public and club screens' : 'public screens only (no GYMEG_SESSION_COOKIE, so the club screens were not measured)';
  assert.deepEqual(found, [], `Table geometry on ${scope}:\n${found.join('\n')}`);
});

test('the language chip rewrites <html lang> and dir, not only the visible text', {skip}, async () => {
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({viewport: {width: 1280, height: 900}});
    const response = await tab.goto(`${BASE}/en/pricing`, {waitUntil: 'domcontentloaded', timeout: 60000});
    if (!response || response.status() >= 400) {
      assert.fail(`the page did not load — HTTP ${response ? response.status() : 'no response'} from ${BASE}/en/pricing. This is the runner or the server, not the layout.`);
    }
    const chip = tab.locator('header a[hreflang="ar"]').first();
    if (!(await chip.count())) {
      console.log('NOT MEASURED: /en/pricing — the header has no language chip (header a[hreflang="ar"]), so the switch was not exercised');
      return;
    }
    await Promise.all([
      tab.waitForURL((url) => !/^\/en(\/|$)/.test(new URL(url).pathname), {timeout: 30000}),
      chip.click(),
    ]);
    await tab.waitForTimeout(500);
    const after = await tab.evaluate(() => ({path: location.pathname, lang: document.documentElement.lang, dir: document.documentElement.dir}));
    assert.equal(after.lang, 'ar', `switched to Arabic and landed on ${after.path}, but <html lang> is still "${after.lang}"`);
    assert.equal(after.dir, 'rtl', `switched to Arabic and landed on ${after.path}, but <html dir> is still "${after.dir}"`);
  } finally {
    await browser.close();
  }
});
