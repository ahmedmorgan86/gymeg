// The scrollbar is part of the theme: a fixed grey thumb on a light page is the one control that
// still looks pasted on. These assertions pin the three tokens, both mechanisms, and the rule
// that a scroll container never needs its own scrollbar styling.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));

test('both themes define the three scrollbar tokens', () => {
  for (const token of ['--scroll-thumb:', '--scroll-thumb-hover:', '--scroll-track:']) {
    const hits = css.split(token).length - 1;
    assert.ok(hits >= 2, `${token} is defined for the light and the dark theme (found ${hits})`);
  }
  assert.match(css, /:root\{[^}]*--scroll-thumb:/, 'the light theme carries the tokens');
  assert.match(css, /\.theme-dark\{[^}]*--scroll-thumb:/, 'the dark theme carries the tokens');
});

test('the tokens are mixed from the theme, not fixed colours', () => {
  const block = css.slice(css.indexOf('--scroll-thumb:'));
  assert.match(block, /color-mix\(in srgb, var\(--muted\)/, 'the light thumb is a mix of the theme ink');
  assert.match(block, /color-mix\(in srgb, var\(--text\)/, 'the dark thumb is a mix of the theme text');
  assert.match(block, /var\(--pt-primary\)/, 'hover follows the club brand colour');
});

test('Firefox and WebKit get the same three values', () => {
  assert.match(css, /\*\{scrollbar-color:var\(--scroll-thumb\) var\(--scroll-track\)/, 'scrollbar-color uses the tokens');
  assert.match(css, /\*::-webkit-scrollbar-thumb\{background:var\(--scroll-thumb\)/, 'the webkit thumb uses the same token');
  assert.match(css, /\*::-webkit-scrollbar-thumb:hover\{background:var\(--scroll-thumb-hover\)/, 'hover uses the same token');
  assert.match(css, /\*::-webkit-scrollbar-track\{background:var\(--scroll-track\)/, 'the track uses the same token');
});

test('a phone gets a hairline bar and no physical side is hard-coded', () => {
  assert.match(css, /@media\(max-width:850px\)\{[\s\S]*?::-webkit-scrollbar\{width:3px;height:3px\}/, 'the phone bar is 3px');
  const scrollbarRules = css.slice(css.indexOf('--scroll-thumb:')).split('\n').filter((l) => /scrollbar/.test(l)).join('\n');
  assert.ok(!/(margin|padding|border)-(left|right)/.test(scrollbarRules), 'no left/right is hard-coded, so RTL needs no override');
});
