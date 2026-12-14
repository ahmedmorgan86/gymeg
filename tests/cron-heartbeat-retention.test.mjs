import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('seven cron finishes all stay in the trace, newest first', async () => {
  // Run the production UPDATE against PostgreSQL, with deterministic timestamps.
  const source = readFileSync(new URL('../app/lib/cron-heartbeat.ts', import.meta.url), 'utf8');
  const statement = source.match(/`(UPDATE gymos\.messaging_cron_runs SET[\s\S]*?WHERE name=\$1)`/)?.[1];
  assert.ok(statement, 'production heartbeat UPDATE must be present');
  const query = statement.replaceAll('now()', '$5::timestamptz');
  const db = new PGlite();
  try {
    await db.exec(`CREATE SCHEMA gymos;
      CREATE TABLE gymos.messaging_cron_runs (
        name text PRIMARY KEY, last_started_at timestamptz, last_finished_at timestamptz,
        last_status text, last_source text, last_sent int, last_detail jsonb, updated_at timestamptz
      );
      INSERT INTO gymos.messaging_cron_runs (name,last_detail) VALUES ('probe','{}');`);
    for (let run = 1; run <= 7; run++) {
      const at = `2026-12-12T00:00:0${run}Z`;
      await db.query('UPDATE gymos.messaging_cron_runs SET last_started_at=$1,last_source=$2 WHERE name=$3', [at, `run-${run}`, 'probe']);
      await db.query(query, ['probe', 'ok', run, JSON.stringify({sent: run}), at]);
    }
    const {rows: [latest]} = await db.query(`SELECT last_sent, last_detail->'recent' AS recent FROM gymos.messaging_cron_runs WHERE name='probe'`);
    assert.equal(latest.last_sent, 7);
    assert.deepEqual(latest.recent.map(({source, sent}) => [source, sent]), [["run-7",7],["run-6",6],["run-5",5],["run-4",4],["run-3",3],["run-2",2],["run-1",1]], 'a night of runs must not roll out by the morning');
  } finally {
    await db.close();
  }
});
