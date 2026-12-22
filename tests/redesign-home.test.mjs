import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');
const tokens = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');

test('redesign hero leads with a clear benefit headline, price as support', () => {
  assert.match(site, /دير جيمك كله من مكان واحد/);
  assert.match(site, /Run your whole gym from one place/);
  assert.doesNotMatch(site, /نظام تشغيل الجيم بتاعك|السعر النهائي، من غير مكالمة/);
  assert.match(site, /14 يوم مجانًا — من غير كارت — إلغاء في أي وقت/);
  assert.match(site, /data-testid="hero-price"/);
});

test('control room visual, marquee and calculator keep measurement hooks', () => {
  assert.match(site, /controlRoom/);
  assert.match(site, /data-count="128"/);
  assert.match(site, /marqueeTrack/);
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
