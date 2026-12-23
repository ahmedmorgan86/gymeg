import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join, dirname, resolve} from 'node:path';

// 24 December 2026: the production build died with "Reading from node:crypto is not handled by
// plugins". The console is a client component and imported one small function - moneyVisible - from
// workspace-packet, which hashes with node:crypto, so the whole server module came into the browser
// bundle with it. tsc and lint were both clean; only the build saw it.
//
// The rule this test enforces: a client file may not reach a node:* module or next/headers through
// runtime imports. Type-only imports are fine - they are erased - which is why they are skipped.

const root = process.cwd();
function sourceFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules') sourceFiles(path, out);
    } else if (/\.(ts|tsx)$/.test(name)) {
      out.push(path.replace(root + '/', ''));
    }
  }
  return out;
}

function isClient(path) {
  return /^['"]use client['"]/.test(readFileSync(path, 'utf8').slice(0, 400));
}

function runtimeImports(path) {
  const source = readFileSync(path, 'utf8');
  const specs = [];
  for (const match of source.matchAll(/(^|\n)\s*(import|export)\s+(type\s+)?[^;]*?from\s*['"]([^'"]+)['"]/g)) {
    if (match[3]) continue;
    specs.push(match[4]);
  }
  for (const match of source.matchAll(/import\s*\(\s*['"]([^'"]+)['"]/g)) specs.push(match[1]);
  return specs;
}

function resolveSpec(from, spec) {
  let base;
  if (spec.startsWith('@/')) base = resolve(root, spec.slice(2));
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec);
  else return null;
  for (const candidate of [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx']) {
    try {
      if (statSync(candidate).isFile()) return candidate.replace(root + '/', '');
    } catch {
      // try the next shape
    }
  }
  return null;
}

const SERVER_ONLY = /['"](node:crypto|node:fs|node:os|node:path|node:child_process|next\/headers|next\/server)['"]/;

test('no client file reaches server-only modules through runtime imports', () => {
  const files = sourceFiles('app').concat(['proxy.ts']);
  const graph = new Map(files.map((file) => [file, runtimeImports(file).map((spec) => resolveSpec(file, spec)).filter(Boolean)]));
  const leaks = [];
  for (const start of files.filter(isClient)) {
    const seen = new Set([start]);
    const queue = [[start]];
    while (queue.length) {
      const trail = queue.shift();
      const current = trail[trail.length - 1];
      for (const dep of graph.get(current) ?? []) {
        if (seen.has(dep)) continue;
        if (SERVER_ONLY.test(readFileSync(dep, 'utf8'))) {
          leaks.push([...trail, dep].join(' > '));
          continue;
        }
        seen.add(dep);
        queue.push([...trail, dep]);
      }
    }
  }
  assert.deepEqual(leaks, [], 'a client bundle would pull in a server-only module');
});

test('the money rule is reachable from the console without the packet', () => {
  const consoleSource = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  assert.match(consoleSource, /import \{moneyVisible\} from '\.\/lib\/money-visibility'/, 'the console imports the rule on its own');
  assert.doesNotMatch(consoleSource, /from '\.\/lib\/workspace-packet'/, 'and not through the server packet');
  const rule = readFileSync(new URL('../app/lib/money-visibility.ts', import.meta.url), 'utf8');
  assert.match(rule, /if\(role==='coach'\)return false/, 'coaches never see money');
  assert.match(rule, /if\(role==='reception'\)return grants\.some/, 'reception sees money only with a grant');
  const packet = readFileSync(new URL('../app/lib/workspace-packet.ts', import.meta.url), 'utf8');
  assert.match(packet, /export \{MONEY_GRANTS, moneyVisible\}/, 'the packet still exports the rule for its own callers');
});
