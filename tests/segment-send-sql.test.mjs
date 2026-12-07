import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/** PostgreSQL cannot infer a type for a parameter the statement never uses, so a SQL
 *  string that jumps over a number ($1, $3) is refused at parse time and the club sees a
 *  generic failure. Every segment-send statement numbers its parameters from one, with no
 *  gaps, and the outbox insert casts each one so nothing is left for the server to guess. */

const sources = ['../app/lib/segment-send.ts', '../app/api/whatsapp/segment/route.ts']
  .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
  .join('\n');

function statements(source) {
  const out = [];
  for (const quote of ['`', '"']) {
    const parts = source.split(quote);
    for (let i = 1; i < parts.length; i += 2) {
      const sql = parts[i];
      if (sql.includes('${')) continue;
      if (!/\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(sql)) continue;
      out.push(sql);
    }
  }
  return out;
}

function placeholders(sql) {
  return [...new Set([...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
}

test('every segment-send statement numbers its parameters from one without gaps', () => {
  const list = statements(sources);
  assert.ok(list.length >= 1, 'expected the segment-send SQL to be reachable from the source');
  for (const sql of list) {
    const numbers = placeholders(sql);
    if (!numbers.length) continue;
    const expected = Array.from({length: numbers.at(-1)}, (_, index) => index + 1);
    assert.deepEqual(numbers, expected, `parameter gap in: ${sql.trim().slice(0, 80)}`);
  }
});

test('the outbox insert casts every parameter it binds', () => {
  const insert = statements(sources).find((sql) => sql.includes('INSERT INTO gymos.whatsapp_outbox'));
  assert.ok(insert, 'the outbox insert must stay in the source');
  for (const number of placeholders(insert)) {
    const pattern = new RegExp(`\\$${number}::text`);
    assert.match(insert, pattern, `parameter $${number} must be cast to text`);
  }
});

test('a thrown statement is logged instead of collapsing into the generic banner', () => {
  const route = readFileSync(new URL('../app/api/whatsapp/segment/route.ts', import.meta.url), 'utf8');
  assert.match(route, /console\.error\('segment-send failed:'/);
});
