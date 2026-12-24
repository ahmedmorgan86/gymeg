import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');
const tokens = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');

test('redesign hero leads with a clear benefit headline, price as support', () => {
  // The headline is one sentence in two spans (the second line carries the accent, as his design
  // board draws it), so the guard checks the two halves rather than the joined string.
  assert.match(site, /دير جيمك كله /);
  assert.match(site, /من مكان واحد/);
  assert.match(site, /Run your whole gym /);
  assert.match(site, /from one place/);
  assert.doesNotMatch(site, /نظام تشغيل الجيم بتاعك|السعر النهائي، من غير مكالمة/);
  // The trial claim moved from a line of its own into the hero's own button: the page no longer
  // carries the separate «14 يوم مجانًا — من غير كارت» paragraph, by the owner's instruction
  // (23 December 2026), so the guard follows the claim to where it now lives.
  assert.match(site, /ابدأ تجربة 14 يومًا/);
  assert.match(site, /data-testid="hero-price"/);
});

test('control room visual, hero pills and calculator keep measurement hooks', () => {
  assert.match(site, /controlRoom/);
  assert.match(site, /data-count="128"/);
  // The volt marquee came out on 24 December (b1cf340, "the volt marquee comes out": his board
  // puts three pills under the hero and does not have the band). The guard follows the board: it
  // now holds the three pills that replaced the marquee in place, so a future redesign cannot drop
  // them silently. The marquee's CSS is left in the stylesheet; nothing renders it.
  assert.match(site, /عربي \+ EN/);
  assert.match(site, /نسخة مشفرة كاملة يوميًا/);
  assert.doesNotMatch(site, /marqueeTrack/);
  assert.match(site, /calculator/);
  assert.match(site, /data-measure="tour_open"/);
  assert.match(site, /<PublicMeasurement\/>/);
});

test('purple-led tokens exist and motion respects reduced motion', () => {
  assert.match(tokens, /--gx-purple:#7C3AED/);
  assert.match(tokens, /--gx-volt:#C6F135/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.marqueeTrack\{[^}]*animation:marqueeMove/);
});
