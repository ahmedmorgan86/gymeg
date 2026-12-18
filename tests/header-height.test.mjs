// The header was 56px at 390 and 70px at 768 where the design review asks for 48: three
// breakpoints each carried their own height, so the bar grew as the screen narrowed. One height
// at every narrow width is the rule, and this is what holds it (design review, 19 December 2026).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

test('the header is 48px at every narrow width', () => {
  for (const width of ['1000px', '720px', '480px']) {
    const rule = css.match(new RegExp(`@media\\(max-width:${width}\\)\\{:root\\{--admin-topbar-h:([0-9]+)px\\}\\}`));
    assert.ok(rule, `a rule exists at ${width}`);
    assert.equal(rule[1], '48', `the header at ${width} is 48px`);
  }
});

test('no narrow breakpoint still carries an older height', () => {
  assert.ok(!/max-width:(1000|720|480)px\)\{:root\{--admin-topbar-h:(56|65|70)px/.test(css));
});
