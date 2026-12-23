// 23 December 2026: the landing page fetched three of the five static Cairo faces - about 95 KB in
// three requests the browser only discovered after it had parsed the CSS, so Arabic text painted
// late. One variable face answers every weight in 30,896 bytes, and the root layout preloads it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('one Cairo face covers every weight, and the five static ones are gone', () => {
  const css = read('app/globals.css');
  const faces = css.match(/@font-face\{font-family:Cairo[^}]*\}/g) ?? [];
  assert.equal(faces.length, 1, `expected one Cairo face, found ${faces.length}`);
  assert.match(faces[0], /font-weight:200 1000/, 'the variable range, not a single weight');
  assert.match(faces[0], /cairo-ar-var\.woff2/);
  assert.doesNotMatch(css, /cairo-[0-4]-ar\.woff2/, 'no static Arabic face is left in the CSS');
});

test('the face is 31 KB and is preloaded before the first paint', () => {
  const bytes = statSync(new URL('../public/fonts/cairo-ar-var.woff2', import.meta.url)).size;
  assert.ok(bytes < 40000, `the variable face is ${bytes} bytes`);
  const layout = read('app/layout.tsx');
  assert.match(layout, /rel="preload" href="\/fonts\/cairo-ar-var\.woff2" as="font" type="font\/woff2"/);
  assert.match(layout, /crossOrigin="anonymous"/, 'a font preload without crossorigin is fetched twice');
});

test('the Latin range still falls back exactly as it did, and the PDF fonts are untouched', () => {
  const css = read('app/globals.css');
  assert.match(css, /unicode-range:U\+0600-06FF/, 'the Arabic range is declared, so Latin is not forced onto it');
  assert.ok(statSync(new URL('../public/fonts/cairo-0.ttf', import.meta.url)).size > 1000, 'the PDF font is still there');
  assert.ok(statSync(new URL('../public/fonts/cairo-3.ttf', import.meta.url)).size > 1000);
});
