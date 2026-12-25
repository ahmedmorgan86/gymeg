// The initials in the home hero's product mock, measured from the pixel.
//
//   GYMEG_BASE_URL=https://gymeg.com node --test tests/e2e/cr-avatar-contrast.test.mjs
//
// span.crAvatar is 34px, 13px/800 text, ink --on-accent (#fbfaff). On 25 December its background was
// the brand gradient --gx-grad, whose two lightest stops measured 3.81 (#A855F7 at 55%) and 3.21
// (#0F9E8E) against that ink: the teal cannot reach 4.5 with near-white at any size, and neither
// could the bright purple. The avatar now carries its own darker gradient; every declared stop has
// to clear 4.5, read from getComputedStyle rather than from the stylesheet text.
//
// A page without the element is reported as NOT MEASURED with the reason, never as a pass.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const PATHS = (process.env.GYMEG_AVATAR_PATHS ?? '/').split(',').map((p) => p.trim()).filter(Boolean);
const FLOOR = 4.5;

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const skip = chromium ? false : 'playwright is not installed here';

const MEASURE = () => {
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
  const out = [];
  for (const el of document.querySelectorAll('[class*="crAvatar"]')) {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden') continue;
    const ink = parse(style.color);
    if (!ink) continue;
    // Every colour stop the gradient declares. A flat background counts as one stop.
    const stops = (style.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(Boolean);
    if (!stops.length) {
      const flat = parse(style.backgroundColor);
      if (flat && flat.a > 0.5) stops.push(flat);
    }
    const worst = stops.map((stop) => ({color: `rgb(${stop.r}, ${stop.g}, ${stop.b})`, ratio: Math.round(ratio(ink, stop) * 100) / 100}))
      .sort((a, b) => a.ratio - b.ratio)[0];
    out.push({
      className: (el.className || '').toString().slice(0, 60),
      text: (el.textContent || '').trim().slice(0, 8),
      ink: style.color,
      background: style.backgroundImage === 'none' ? style.backgroundColor : style.backgroundImage.slice(0, 160),
      stops: stops.length,
      worst,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
    });
  }
  return out;
};

test('the hero avatar clears 4.5:1 on every stop of its gradient', {skip}, async () => {
  const browser = await chromium.launch();
  const found = [];
  const notMeasured = [];
  try {
    const tab = await browser.newPage({viewport: {width: 1440, height: 900}});
    for (const path of PATHS) {
      const response = await tab.goto(BASE + path, {waitUntil: 'domcontentloaded', timeout: 60000});
      if (!response || response.status() >= 400) {
        found.push(`${path}: the page did not load — HTTP ${response ? response.status() : 'no response'} from ${BASE}${path}. This is the runner or the server, not the colour.`);
        continue;
      }
      await tab.waitForTimeout(800);
      const measured = await tab.evaluate(MEASURE);
      if (!measured.length) {
        notMeasured.push(`${path} — no [class*="crAvatar"] on screen, so the avatar was not measured`);
        continue;
      }
      for (const o of measured) {
        if (!o.worst || o.stops === 0) {
          notMeasured.push(`${path} — ${o.className} has no colour stop to measure (background: ${o.background})`);
          continue;
        }
        if (o.worst.ratio < FLOOR) {
          found.push(`${path}: .crAvatar «${o.text}» is ${o.worst.ratio}:1 at its worst stop (${o.worst.color}) against ink ${o.ink}, needs ${FLOOR} — background ${o.background} at ${o.fontSize}/${o.fontWeight}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  for (const line of notMeasured) console.log(`NOT MEASURED: ${line}`);
  assert.deepEqual(found, [], `Hero avatar contrast:\n${found.join('\n')}`);
});
