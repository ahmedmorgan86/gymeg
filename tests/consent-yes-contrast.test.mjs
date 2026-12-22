import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The consent screen's "I agree" is the one action on that page, and it painted the label on a
// gradient that ran from #7C3AED to #A855F7. On the light stop the label read 5.49:1, on the
// bright stop 3.81:1 - no single ink clears 4.5:1 across that range, so the range is what has
// to change. 21 December, from the stylesheet; the page needs a live token, so this is the
// arithmetic that CI can hold, not a rendered measurement.

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const consent = strip(readFileSync(new URL('../app/consent/[token]/consent.module.css', import.meta.url), 'utf8'));
const globals = strip(readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8'));

const channel = (v) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const luminance = (hex) => {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const fill = [...consent.matchAll(/\.yes\s*\{([^}]*)\}/g)].map((m) => m[1]).filter((b) => b.includes('gradient')).pop();
const ink = globals.match(/--on-accent:\s*(#[0-9a-f]{3,8})/i)?.[1];

test('the agree button still paints a gradient', () => {
  assert.ok(fill, 'a gradient rule for .yes exists');
});

test('every stop of that gradient clears 4.5:1 against the label', () => {
  assert.ok(ink, 'the label colour is the shared --on-accent');
  const stops = [...fill.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
  assert.ok(stops.length >= 2, 'both stops are literal colours');
  for (const stop of stops) {
    const value = ratio(ink, stop);
    assert.ok(value >= 4.5, `${ink} on ${stop} is ${value.toFixed(2)}:1, needs 4.5:1`);
  }
});

test('the bright accent stop is not used as a fill behind text', () => {
  assert.doesNotMatch(fill, /--gx-purple-bright/, 'the #A855F7 stop is the one that fails');
});
