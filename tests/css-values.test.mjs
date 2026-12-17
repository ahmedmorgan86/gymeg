// A CSS value that cannot parse is dropped by the browser without an error anywhere, so a shadow or a
// border simply stops painting and nobody sees a failing check. The 2026-12-17 drawer menu had
// `box-shadow: 0 8px 24px var(--ink)2`, which the browser threw away whole. This catches the class:
// a var() token followed directly by more value text is never valid CSS.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

function cssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' || name === '.next' ? [] : cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

test('no CSS value glues text onto a var() token', () => {
  const offenders = [];
  for (const file of [...cssFiles('app'), ...cssFiles('components')]) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/var\(--[A-Za-z0-9_-]+\)[A-Za-z0-9%#.]/g)) {
      offenders.push(file + ' -> ' + match[0]);
    }
  }
  assert.deepEqual(offenders, [], 'a var() token must be followed by a space, comma, ) or ; - or the whole value is dropped');
});
