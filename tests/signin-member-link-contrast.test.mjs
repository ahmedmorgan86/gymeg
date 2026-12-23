import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 23 December 2026: the member-portal link under the sign-in card measured 5.20:1 in light mode
// (#7C3AED on #F5F3FF) while the rest of that footer holds 9:1 or better. The reviewer read it as
// barely there, so the light palette got a darker purple. This pins the number, not the intent.
const css = readFileSync(new URL('../app/sign-in/login.module.css', import.meta.url), 'utf8');

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('the member-portal link clears 9:1 on the light sign-in surface', () => {
  const light = /html\[data-theme="light"\]\) \.memberStrip a\{color:(#[0-9A-Fa-f]{6})\}/.exec(css)?.[1];
  assert.ok(light, 'the light palette sets its own colour for this link');
  const ratio = contrast(light, '#F5F3FF');
  assert.ok(ratio >= 9, `the link measures ${ratio.toFixed(2)}:1 on the light surface, under the 9:1 the footer holds`);
});

test('the dark palette keeps the accent it already passed with', () => {
  assert.match(css, /\.memberStrip a\{color:var\(--ink-accent\)/, 'the base rule still follows the theme accent');
  const ratio = contrast('#C4B5FD', '#12101C');
  assert.ok(ratio >= 9, `the dark accent measures ${ratio.toFixed(2)}:1`);
});

test('the terms and privacy links clear 9:1 in both palettes', () => {
  const light = /html\[data-theme="light"\]\) \.links a,:global\(html\[data-theme="light"\]\) \.legal a\{color:(#[0-9A-Fa-f]{6})\}/.exec(css)?.[1];
  const dark = /html\[data-theme="dark"\]\) \.links a,:global\(html\[data-theme="dark"\]\) \.legal a\{color:(#[0-9A-Fa-f]{6})\}/.exec(css)?.[1];
  assert.ok(light && dark, 'both palettes set their own colour for these links');
  const onLight = contrast(light, '#FCFCFE');
  const onDark = contrast(dark, '#1B1729');
  assert.ok(onLight >= 9, `terms/privacy measure ${onLight.toFixed(2)}:1 on the light card`);
  assert.ok(onDark >= 9, `terms/privacy measure ${onDark.toFixed(2)}:1 on the dark card`);
});
