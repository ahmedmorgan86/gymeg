// 23 December 2026: /favicon.ico was 25 KB, fetched on every single visit - a tax for a picture a
// tab draws at 16 or 32 pixels. The .ico now carries only the sizes a browser picks from, and the
// metadata names the SVG first so a modern browser never asks for the .ico at all.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the .ico carries the sizes a tab uses, and nothing else', () => {
  const bytes = statSync(new URL('../public/favicon.ico', import.meta.url)).size;
  assert.ok(bytes <= 6000, `favicon.ico is ${bytes} bytes; it was 25003`);
  const ico = readFileSync(new URL('../public/favicon.ico', import.meta.url));
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i += 1) sizes.push(ico[6 + i * 16] || 256);
  assert.deepEqual(sizes, [16, 24, 32, 48], 'the 64/128/256 entries are gone');
});

test('the metadata names the SVG first, so a modern browser never asks for the .ico', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /icons:\{icon:\[\{url:"\/favicon\.svg[^"]*",type:"image\/svg\+xml"\},\{url:"\/favicon\.ico",sizes:"16x16 24x24 32x32 48x48"/, 'the SVG comes first, and the .ico is sized rather than "any"');
  assert.doesNotMatch(layout, /sizes:"any"/, 'no icon entry tells a browser to take the .ico whatever it can draw');
  assert.ok(statSync(new URL('../public/favicon.svg', import.meta.url)).size < 2000, 'the SVG is small');
});
