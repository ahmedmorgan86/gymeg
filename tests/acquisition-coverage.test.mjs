import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';

// Every place the app can take a database connection is recorded in a snapshot, so a new one
// cannot be added without this test failing and a reviewer seeing it. The point is coverage of
// the acquisition recorder: a connection path that is not measured is a blind spot in the only
// evidence that will decide whether a connection budget is viable.
//
// `pool.query(...)` is deliberately not a separate pattern: pg's Pool.query acquires through
// connect(), which database.ts instruments, so a pool query is measured without being wrapped
// itself. `Statement.execute` and `readTransaction` are covered by the patterns below because
// both reach the pool through `getPool()` or through the pool passed to them.
const SURFACES = {
  'getPool(': /\bgetPool\s*\(/,
  '.connect(': /\.connect\s*\(/,
  readTransaction: /\breadTransaction\b|\bwithReadTransaction\b/,
};

// The recorder itself, the pool it wraps, and the read primitive it measures. Nothing else is
// exempt: a file that acquires a connection must appear in the snapshot.
const EXEMPT = new Set([
  'app/lib/database.ts',
  'app/lib/db-acquisition-stats.ts',
  'app/lib/read-transaction.ts',
]);

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(entry.name)) out.push(full);
  }
  return out;
};

test('the set of database acquisition surfaces matches the recorded snapshot', () => {
  const snapshot = JSON.parse(readFileSync('tests/fixtures/acquisition-surfaces.json', 'utf8'));
  const files = walk('app').sort();
  for (const [name, pattern] of Object.entries(SURFACES)) {
    const actual = files.filter((file) => pattern.test(readFileSync(file, 'utf8')) && !EXEMPT.has(file));
    const recorded = (snapshot[name] ?? []).filter((file) => !EXEMPT.has(file));
    const added = actual.filter((file) => !recorded.includes(file));
    const removed = recorded.filter((file) => !actual.includes(file));
    assert.deepEqual(
      {added, removed},
      {added: [], removed: []},
      `${name}: a new acquisition path must be added to tests/fixtures/acquisition-surfaces.json ` +
        `(regenerate with node scripts/snapshot-acquisition-surfaces.mjs) and the recorder must cover it`,
    );
  }
});

test('the recorder is wired into the pool', () => {
  const source = readFileSync('app/lib/database.ts', 'utf8');
  assert.match(source, /instrumentAcquisitions\(pool\)/, 'the pool must be instrumented where it is created');
  assert.match(source, /scheduleAcquisitionFlush\(/, 'a flush must be scheduled from the request path');
  assert.match(source, /function instrumentAcquisitions/, 'the wrapper must exist in the module that owns the pool');
});

test('the flush is guarded for callers that are not requests', () => {
  const source = readFileSync('app/lib/db-acquisition-stats.ts', 'utf8');
  assert.match(source, /try\{[\s\S]{0,200}after\(/, 'after() must be called inside a try');
  assert.match(source, /catch\{[\s\S]{0,120}void run\(\)/, 'a non-request caller must still flush without throwing');
  assert.match(source, /flushAcquisitionStats\(client\)[\s\S]{0,80}catch\(error\)/, 'the async flush body needs its own catch');
});

test('the migration grants and policies the two tables', () => {
  const sql = readFileSync('supabase/migrations/20261215040000_db_acquisition_stats.sql', 'utf8');
  for (const table of ['db_acquisition_stats', 'db_acquisition_samples']) {
    assert.match(sql, new RegExp(`GRANT SELECT, INSERT, UPDATE, DELETE ON gymos\\.${table} TO gymos_app`), `${table} grant`);
    assert.match(sql, new RegExp(`ALTER TABLE gymos\\.${table} ENABLE ROW LEVEL SECURITY`), `${table} RLS`);
    assert.match(sql, new RegExp(`CREATE POLICY \\w+ ON gymos\\.${table} TO gymos_app`), `${table} policy`);
  }
  assert.ok(existsSync('supabase/migrations/20261215040000_db_acquisition_stats.sql'));
});
