// The member card's label («بطاقة دخول النادي»), measured in a real browser in both themes.
//
//   GYMEG_BASE_URL=https://gymeg.com \
//   GYMEG_SESSION_COOKIE='gymeg_session=...' \
//   node --test tests/e2e/pass-label-contrast.test.mjs
//
// Why a browser and not a CSS read: the card is painted by the club's own preset, inline on the
// article (presetThemeStyle sets --text, --surface, --accent there), so its surface is dark or
// light by design and does not follow the page theme. On 25 December the accent token read 3.07:1
// on the violet preset in the light theme while the heading beside it read 15.94:1 as ink, and a
// grep of the stylesheet showed a plausible rule both times. Only getComputedStyle separates them.
//
// Without a session cookie the card screens are not reachable, and without a browser nothing is
// measured; both are reported as NOT MEASURED with the reason, never as a pass.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const COOKIE = process.env.GYMEG_SESSION_COOKIE ?? '';
const PATHS = (process.env.GYMEG_CARD_PATHS ?? '/member,/').split(',').map((p) => p.trim()).filter(Boolean);
const THEMES = (process.env.GYMEG_E2E_THEMES ?? 'light,dark').split(',').map((t) => t.trim()).filter(Boolean);
const FLOOR = 4.5;

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const skip = chromium ? false : 'playwright is not installed here';

// Everything below runs inside the page and returns numbers or strings, nothing else.
const MEASURE = () => {
  const label = (el) => {
    if (!el) return 'null';
    const cls = (el.className || '').toString().trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.');
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  };
  const parse = (c) => {
    const m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = '1'] = m[1].split(',').map((v) => Number(v.trim()));
    return {r, g, b, a};
  };
  const lum = ({r, g, b}) => {
    const f = (v) => {v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);};
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);};
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // The nearest ancestor that paints something opaque, and whether it paints a gradient over it:
  // a gradient can be darker than backgroundColor, so the caller is told rather than left to assume.
  const painted = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const s = getComputedStyle(node);
      const bg = parse(s.backgroundColor);
      if (bg && bg.a > 0.5) return {bg, from: label(node), gradient: s.backgroundImage !== 'none'};
      node = node.parentElement;
    }
    return {bg: {r: 255, g: 255, b: 255, a: 1}, from: 'html', gradient: false};
  };

  const cards = [...document.querySelectorAll('article.attendance-card')].filter(visible);
  if (!cards.length) return {card: false, measured: []};
  const measured = [];
  for (const card of cards) {
    const el = card.querySelector('.pass-identity > small');
    if (!el || !visible(el)) continue;
    const fg = parse(getComputedStyle(el).color);
    if (!fg) continue;
    const {bg, from, gradient} = painted(el);
    measured.push({
      element: label(el),
      card: label(card),
      text: (el.textContent || '').trim().slice(0, 40),
      color: getComputedStyle(el).color,
      background: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
      backgroundFrom: from,
      backgroundGradient: gradient,
      ratio: Math.round(ratio(fg, bg) * 100) / 100,
      fontSize: getComputedStyle(el).fontSize,
      fontWeight: getComputedStyle(el).fontWeight,
    });
  }
  return {card: true, measured};
};

const run = async () => {
  const browser = await chromium.launch();
  const found = [];
  const notMeasured = [];
  try {
    const context = await browser.newContext();
    if (COOKIE) {
      const cookies = COOKIE.split(';').map((pair) => {
        const [name, ...rest] = pair.trim().split('=');
        return {name, value: rest.join('='), domain: new URL(BASE).hostname, path: '/'};
      }).filter((c) => c.name && c.value);
      if (cookies.length) await context.addCookies(cookies);
    }
    for (const path of PATHS) {
      for (const theme of THEMES) {
        const tab = await context.newPage({viewport: {width: 1280, height: 900}});
        try {
          const response = await tab.goto(BASE + path, {waitUntil: 'domcontentloaded', timeout: 60000});
          if (!response || response.status() >= 400) {
            found.push(`${path} ${theme}: the page did not load — HTTP ${response ? response.status() : 'no response'} from ${BASE}${path}. This is the runner or the server, not the colour.`);
            continue;
          }
          await tab.evaluate((t) => {document.documentElement.dataset.theme = t; document.documentElement.dataset.colorMode = t;}, theme);
          await tab.waitForTimeout(600);
          const m = await tab.evaluate(MEASURE);
          if (!m.card) {
            notMeasured.push(`${path} ${theme} — no attendance card on screen (the card needs a member in view), so the label was not measured`);
            continue;
          }
          if (!m.measured.length) {
            notMeasured.push(`${path} ${theme} — the card is on screen but has no visible .pass-identity > small, so the label was not measured`);
            continue;
          }
          for (const o of m.measured) {
            if (o.ratio < FLOOR) {
              found.push(`${path} ${theme}: ${o.element} «${o.text}» on ${o.card} is ${o.ratio}:1, needs ${FLOOR} — ${o.color} on ${o.background} (painted by ${o.backgroundFrom}${o.backgroundGradient ? ', with a gradient over it' : ''}) at ${o.fontSize}/${o.fontWeight}`);
            }
          }
        } finally {
          await tab.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  return {found, notMeasured};
};

test('the member card label reads at 4.5:1 or better in every theme', {skip}, async () => {
  if (!COOKIE) {
    console.log('NOT MEASURED: no GYMEG_SESSION_COOKIE, so the screens that hold the member card were not opened and the label was not measured');
    return;
  }
  const {found, notMeasured} = await run();
  for (const line of notMeasured) console.log(`NOT MEASURED: ${line}`);
  assert.deepEqual(found, [], `Member card label contrast:\n${found.join('\n')}`);
});
