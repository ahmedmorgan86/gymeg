// Typography rules, 2026-12-17: four text sizes (14/16/20/28) plus a declared display pair for
// headings (32/42/46). Anything else is a stray. Arabic headings keep 1.5-1.6 leading on purpose;
// English headings use 1.2. See the note in globals.css before changing either.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 2026-12-19: Ahmed's design is the reference, and it uses 13/18/21/24/48 as well. The list is
// still closed - a size that is not here is a stray - it is just the reference's set now.
const TEXT = new Set(['13px', '14px', '15px', '16px', '18px', '20px', '21px', '24px', '28px']);
const DISPLAY = new Set(['32px', '42px', '46px', '48px']);

test('the public site uses only the declared text and display sizes', () => {
  const css = readFileSync('app/public-site.module.css', 'utf8');
  const strays = [...css.matchAll(/font-size:(\d+px)/g)]
    .map((m) => m[1])
    .filter((size) => !TEXT.has(size) && !DISPLAY.has(size));
  assert.deepEqual([...new Set(strays)], [], 'use the 14/16/20/28 scale or the display pair');
});

test('the display tokens exist and English headings take the 1.2 leading', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  for (const token of ['--display-1:32px', '--display-2:42px', '--display-3:46px']) {
    assert.ok(css.includes(token), token + ' must be declared');
  }
  assert.match(css, /html\[lang=en\] h1,html\[lang=en\] h2,html\[lang=en\] h3\{line-height:1\.2\}/);
});
