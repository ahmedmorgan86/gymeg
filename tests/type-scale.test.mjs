// Typography rules. DESIGN.md §2 is the reference and it is data: tests/harness/design-spec.mjs holds
// the sizes, and design-gate.mjs measures the live page against the same file. Before 23 December
// there were two answers - the gate carried one family and a seven-step scale, this test carried the
// sizes - and the gate reported the specification as a defect.
//
// 23 December: the rule now covers every stylesheet in app/, not just the public site's, and the
// minimum is 13px. 18 files carried hand-written sizes below it (10, 10.5, 11, 11.5, 12) and
// fractional ones (13.5, 14.5, 19, 23) next to the scale; a field label at 11px on a 390 phone is
// the reason the floor exists.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {ALLOWED_FONT_SIZES, MIN_TEXT_PX} from './harness/design-spec.mjs';

function cssFiles(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

test('every stylesheet uses only the declared sizes, and none below the floor', () => {
  const strays = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8');
    for (const match of css.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      const size = `${match[1]}px`;
      if (!ALLOWED_FONT_SIZES.has(size)) strays.push(`${file} -> ${size}`);
      else if (Number(match[1]) < MIN_TEXT_PX) strays.push(`${file} -> ${size} (below ${MIN_TEXT_PX}px)`);
    }
  }
  assert.deepEqual([...new Set(strays)], [], 'use the declared scale; nothing below 13px');
});

test('a size written as a calc with the reading scale is on the scale too', () => {
  const strays = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8');
    for (const match of css.matchAll(/calc\(\s*([0-9.]+)px\s*\*\s*var\(--reading-scale/g)) {
      const size = `${match[1]}px`;
      if (!ALLOWED_FONT_SIZES.has(size)) strays.push(`${file} -> ${size}`);
    }
  }
  assert.deepEqual([...new Set(strays)], [], 'the reading scale multiplies a declared size, not a stray');
});

test('the display tokens exist and English headings take the 1.2 leading', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  for (const token of ['--display-32:', '--display-42:', '--display-46:']) {
    assert.ok(css.includes(token), token + ' must be declared');
  }
  assert.match(css, /html\[lang=en\] h1,html\[lang=en\] h2,html\[lang=en\] h3\{line-height:1\.2\}/);
});
