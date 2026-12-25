import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 25 December 2026, measured from pixels on the live build: purple text sat at 3.27-3.48 on the dark
// surfaces of /sign-in and /clubs, because the fill colour (#7c3aed) was used as a text colour. White
// on that purple passes for a button; the same purple as text on a near-black page does not. The fix
// is a text token, not four element overrides.
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

test('the dark theme carries a purple text token separate from the fill purple', () => {
  const dark = css.slice(css.indexOf('html[data-theme="dark"]{'));
  const block = dark.slice(0, dark.indexOf('}'));
  assert.match(block, /--purple-text:#C4B5FD/i, 'dark purple text is the light lavender');
  const root = css.slice(0, css.indexOf('*{box-sizing'));
  assert.match(root, /--purple-text:#6d28d9/i, 'light purple text stays dark enough for a paper surface');
});

test('the two rules that paint purple text read the text token', () => {
  assert.match(css, /\.commercial-hero>span\{color:var\(--purple-text,#b69aff\)/, 'the hero eyebrow');
  assert.match(css, /\.commercial-terms-content h3\{[^}]*color:var\(--purple-text,#b69aff\)/, 'the terms headings');
  assert.ok(!/\.commercial-hero>span\{color:var\(--purple,/.test(css), 'and not the fill colour');
});
