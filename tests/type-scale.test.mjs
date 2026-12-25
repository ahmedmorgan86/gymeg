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

function sourceFiles(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith('.tsx') || name.endsWith('.ts') ? [path] : [];
  });
}

function cssFiles(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

// 25 December 2026: the member app's bottom tab label is chrome, not reading text, and it is the
// one place where the floor cannot hold. Six Arabic labels share a 302px row at 320, so a column is
// 47px; at the 13px floor the widest label renders 60px wide and the labels paint over each other
// (the 320 frame shows two of them overlapping). At 11px the word measures 46.4px in 47.7px, which
// is why 11px was the measured value before it was replaced with `inherit`. The exemption is written
// here, next to the rule it bends, so the size cannot come back as a bare number without a reason.
const CHROME_SIZE_EXCEPTIONS = [
  {file: 'member-design.css', selector: '.member-bottom-nav button span', size: '11px'},
];
function selectorOf(css, at) {
  const open = css.lastIndexOf('{', at);
  if (open < 0) return '';
  let start = open - 1;
  while (start > 0 && !'{};'.includes(css[start])) start--;
  return css.slice(start + 1, open).trim();
}
function exempt(file, selector, size) {
  return CHROME_SIZE_EXCEPTIONS.some(e => file.endsWith(e.file) && selector.includes(e.selector) && e.size === size);
}

test('every stylesheet uses the tokens, and none below the floor', () => {
  // Being on the scale is not enough. A literal 13px is a declared size and it still ignored the
  // reading setting: on the live site the floor held at 13 in normal, large and extra, because a
  // number written into the stylesheet never multiplies --reading-scale. Only the token does. So
  // the rule is the token, and the number itself is checked where the tokens are declared.
  const strays = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8');
    for (const match of css.matchAll(/font-size:\s*([0-9.]+)rem/g)) {
      // rem is anchored to the root, and the root is not the reading setting: a rem size here
      // would be a size the setting cannot raise. It is a token or it is not allowed.
      strays.push(`${file} -> ${match[1]}rem (write a --text-*/--display-* token)`);
    }
    for (const match of css.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      const size = `${match[1]}px`;
      if (exempt(file, selectorOf(css, match.index), size)) continue;
      if (Number(match[1]) < MIN_TEXT_PX) strays.push(`${file} -> ${size} (below ${MIN_TEXT_PX}px)`);
      else if (!ALLOWED_FONT_SIZES.has(size)) strays.push(`${file} -> ${size} (not on the scale)`);
      else strays.push(`${file} -> ${size} (write var(--text-${match[1]}) so the reading setting can raise it)`);
    }
  }
  assert.deepEqual([...new Set(strays)], [], 'use the tokens, not a number: a literal size never grows with the reading setting');
});

test('an inline size in a component is on the scale too', () => {
  // The stylesheets were only half of it: error pages and a few components set fontSize inline,
  // and one of them was 11px. A rule that only reads CSS would have passed while a user still saw it.
  const strays = [];
  for (const file of sourceFiles()) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/fontSize:\s*'([0-9.]+)px'/g)) {
      const size = `${match[1]}px`;
      if (!ALLOWED_FONT_SIZES.has(size) || Number(match[1]) < MIN_TEXT_PX) strays.push(`${file} -> ${size}`);
    }
    for (const match of source.matchAll(/calc\(\s*([0-9.]+)px\s*\*\s*var\(--reading-scale/g)) {
      const size = `${match[1]}px`;
      if (!ALLOWED_FONT_SIZES.has(size) || Number(match[1]) < MIN_TEXT_PX) strays.push(`${file} -> ${size} (inline calc)`);
    }
  }
  assert.deepEqual([...new Set(strays)], [], 'inline sizes follow the same scale and the same floor');
});

test('a size written as a calc with the reading scale is on the scale too', () => {
  // The scale may multiply two kinds of thing, and only two. A text size - a font-size
  // declaration or a --text-* / --display-* token - has to be on the declared scale. A layout
  // dimension may scale with the text as well, but only as its own named custom property, which
  // is how the sidebar grows with the reading setting instead of staying 276px while the words
  // inside it get bigger. A number multiplied by the scale anywhere else is a stray: it hides a
  // size in the middle of a shorthand where nothing checks it.
  const strays = [];
  for (const file of cssFiles()) {
    const css = readFileSync(file, 'utf8');
    for (const match of css.matchAll(/([a-zA-Z-]+)\s*:\s*[^;{}]*?calc\(\s*([0-9.]+)px\s*\*\s*var\(--reading-scale/g)) {
      const [, property, number] = match;
      const size = `${number}px`;
      if (/^(font-size|--text-|--display-)/.test(property)) {
        if (!ALLOWED_FONT_SIZES.has(size)) strays.push(`${file} -> ${property}: ${size}`);
      } else if (!property.startsWith('--')) {
        strays.push(`${file} -> ${property}: ${size} (the scale is only for text sizes and named layout sizes)`);
      }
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
