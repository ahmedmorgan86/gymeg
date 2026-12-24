// The header was 56px at 390 and 70px at 768 where the design review asks for 48: three
// breakpoints each carried their own height, so the bar grew as the screen narrowed. One height
// at every narrow width is the rule, and this is what holds it (design review, 19 December 2026).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));

test('the header itself is 48px at every narrow width', () => {
  // The first attempt changed --admin-topbar-h, which only feeds the sticky offsets: the bar
  // measured 56 at 390 and 70 at 768 because .topbar carries its own height (19 December 2026).
  for (const height of ['70px', '65px', '56px']) {
    assert.ok(!new RegExp(`\\.topbar\\{height:${height}`).test(css), `no .topbar rule still sets ${height}`);
  }
  const heights = [...css.matchAll(/\.topbar\{height:([0-9]+)px/g)].map((m) => m[1]);
  assert.ok(heights.includes('48'), 'the narrow widths are 48px');
  assert.ok(heights.includes('82'), 'the desktop bar keeps its 82px');
});

test('no narrow breakpoint still carries an older height', () => {
  assert.ok(!/max-width:(1000|720|480)px\)\{:root\{--admin-topbar-h:(56|65|70)px/.test(css));
});
