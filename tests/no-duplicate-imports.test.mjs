// A duplicate name inside one import list is a syntax-level error the build refuses outright, and
// it is invisible in review: the list is long, alphabetical-ish, and one extra word reads as noise.
// This guard caught the one that stopped the deploy on 23 December 2026 (app/workspace.tsx declared
// CalendarClock and UserCog twice), and it runs over every .tsx and .ts file in the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

const roots = ['app', 'components', 'hooks', 'lib'];
const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx)$/.test(path)) files.push(path);
  }
};
for (const root of roots) {
  try { walk(new URL('../' + root, import.meta.url).pathname); } catch {}
}

test('no file imports the same name twice from one module', () => {
  const problems = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const pattern = /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
    for (const match of source.matchAll(pattern)) {
      const names = match[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      const seen = new Set();
      for (const name of names) {
        if (seen.has(name)) problems.push(`${file}: ${name} imported twice from ${match[2]}`);
        seen.add(name);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});
