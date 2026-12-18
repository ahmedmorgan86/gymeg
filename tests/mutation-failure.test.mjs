import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  clearMutationFailure,
  lastMutationFailure,
  recordMutationFailure,
} from '../app/lib/mutation-failure.ts';

// On 2026-12-18 «حذف زيارة» closed its dialog with the visit still on the record: mutate()
// answered false, nothing said why, and the caller treated the close as success. These tests
// hold two things still — the reason is kept, and no refusal inside mutate() can be silent.

test('a refusal is remembered until the next one replaces it', () => {
  clearMutationFailure();
  assert.equal(lastMutationFailure(), null);
  recordMutationFailure({reason: 'offline', message: 'no connection'});
  assert.deepEqual(lastMutationFailure(), {reason: 'offline', message: 'no connection'});
  recordMutationFailure({reason: 'busy', message: 'busy'});
  assert.equal(lastMutationFailure()?.reason, 'busy');
  clearMutationFailure();
  assert.equal(lastMutationFailure(), null);
});

function mutateBody() {
  const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('async function mutate(');
  assert.ok(start > 0, 'mutate() is missing from app/workspace.tsx');
  const open = source.indexOf('){', start) + 1;
  let depth = 0;
  let quote = null;
  for (let i = open; i < source.length; i += 1) {
    const c = source[i];
    if (quote) {
      if (c === '\\') i += 1;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  throw new Error('mutate() has no closing brace');
}

test('every refusal inside mutate() records its reason', () => {
  const body = mutateBody();
  assert.equal(
    /return false;/.test(body),
    false,
    'mutate() returns false without recording why; use refuse(reason, message) instead',
  );
  const refusals = body.match(/return refuse\(/g) ?? [];
  assert.ok(refusals.length >= 10, `expected the known refusals to go through refuse(), saw ${refusals.length}`);
});

test('the refusal reasons are a closed set', () => {
  const body = mutateBody();
  const reasons = new Set([...body.matchAll(/refuse\("([a-z]+)"/g)].map(m => m[1]));
  const allowed = new Set(['busy', 'offline', 'support', 'licence', 'forbidden', 'server', 'network']);
  for (const reason of reasons) assert.ok(allowed.has(reason), `unknown refusal reason: ${reason}`);
});
