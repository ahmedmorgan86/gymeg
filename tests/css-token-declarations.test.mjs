// One custom property, one value per scope. globals.css used to declare --muted as
// #9393a5 (2.75:1) in one block while the block that actually applied said #6c6b80
// (4.72:1): a contrast measured on the first number is a measurement of nothing, and
// which of the two wins is a question about cascade order, not about design. A
// property declared twice with two different values in the same scope is a defect.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

function cssFiles(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

// Blocks nested inside @media/@supports are their own scope: the same property may
// legitimately change value there. Duplicates are only a defect inside one block.
export function duplicateDeclarations(source, file = '') {
  const found = [];
  const stack = [];
  let buffer = '';
  const lines = source.split('\n');
  let line = 1;
  let blockStart = 1;
  for (const raw of lines) {
    for (const ch of raw) {
      if (ch === '{') {
        stack.push({selector: buffer.trim().replace(/\s+/g, ' ').slice(0, 80), declarations: new Map(), line: blockStart});
        buffer = '';
        blockStart = line;
      } else if (ch === '}') {
        const block = stack.pop();
        if (block) found.push(...conflicts(block, file));
        buffer = '';
      } else if (ch === ';' && stack.length) {
        const declaration = buffer.trim();
        buffer = '';
        const at = /^(--[A-Za-z0-9-_]+)\s*:\s*(.+)$/.exec(declaration);
        if (at) {
          const scope = stack[stack.length - 1];
          const value = at[2].trim().replace(/\s+/g, ' ');
          const previous = scope.declarations.get(at[1]);
          if (previous && previous.value !== value && !(MODERN.test(value) && !MODERN.test(previous.value))) {
            found.push({file, selector: scope.selector, line, property: at[1], first: previous, second: {value, line}});
          } else if (!previous) {
            scope.declarations.set(at[1], {value, line});
          }
        }
      } else {
        buffer += ch;
      }
    }
    buffer += '\n';
    line += 1;
  }
  return found;
}

function conflicts(block, file) {
  return [];
}

// One legitimate duplicate: a colour declared twice so a browser without the newer
// colour syntax still paints. `.member-hero` sets --hero-ink with color-mix() and then
// again with relative oklch(); the second wins where it is understood and the first
// carries the rest. A plain value next to a plain value is never a fallback.
const MODERN = /^(oklch|oklab|lab|lch|color|light-dark)\(/i;

test('the checker catches the defect it was written for', () => {
  const planted = `.theme {\n  --muted: #9393a5;\n  --ink: #21172f;\n  --muted: #6c6b80;\n}\n`;
  const found = duplicateDeclarations(planted, 'planted.css');
  assert.equal(found.length, 1);
  assert.equal(found[0].property, '--muted');
  assert.equal(found[0].first.value, '#9393a5');
  assert.equal(found[0].second.value, '#6c6b80');
});

test('a newer colour syntax next to an older one is a fallback, not a conflict', () => {
  const planted = `.member-hero { --hero-ink: color-mix(in srgb, var(--pt-primary) 45%, #120a24); --hero-ink: oklch(from var(--pt-primary) 0.42 c h); }\n`;
  assert.deepEqual(duplicateDeclarations(planted, 'planted.css'), []);
});

test('a property that changes inside @media is not a conflict', () => {
  const planted = `.theme { --muted: #6c6b80; }\n@media (prefers-color-scheme: dark) {\n  .theme { --muted: #b2a9c5; }\n}\n`;
  assert.deepEqual(duplicateDeclarations(planted, 'planted.css'), []);
});

test('no stylesheet declares one custom property twice with two values in one scope', () => {
  const offenders = cssFiles().flatMap((file) => duplicateDeclarations(readFileSync(file, 'utf8'), file));
  assert.deepEqual(offenders.map((o) => `${o.file}:${o.line} ${o.selector} ${o.property} ${o.first.value} -> ${o.second.value}`), []);
});
