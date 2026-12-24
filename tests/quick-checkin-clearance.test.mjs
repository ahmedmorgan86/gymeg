import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
test('the floating check-in never covers a field a person is using', () => {
  const band = css.match(/@media \(max-width:430px\)\{[^}]*\.workspace\{padding-bottom:calc\((\d+)px/);
  assert.ok(band, 'the phone page keeps a band below its content');
  assert.ok(Number(band[1]) >= 160, `the band (${band?.[1]}px) clears the 51px button and its 80px offset`);
  assert.match(css, /\.app-shell:has\(input:focus\) \.quick-checkin[^{]*\{opacity:0;pointer-events:none/, 'the button steps aside while a field has focus');
});
