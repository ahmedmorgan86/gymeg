// Read the acquisition statistics and print the report that decides the budget question.
//
// Usage: DATABASE_URL=postgres://... node scripts/acquisition-report.mjs [--since 2026-12-15]
//
// Prints, per caller and route: how many acquisitions would have been refused at each candidate
// budget, the wait/hold percentiles, pool-busy seconds, and the hours whose flush continuity says
// they are partial. Nothing is written and nothing is changed.
import pg from 'pg';

const since = (() => {
  const i = process.argv.indexOf('--since');
  return i > 0 ? process.argv[i + 1] : null;
})();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(2);
}

const pool = new pg.Pool({connectionString: url, ssl: /supabase\.(co|com)/.test(url) ? {rejectUnauthorized: true} : undefined});

const sql = `
SELECT caller, route,
       sum(acquisitions)::int AS acquisitions,
       max(wait_p99) AS wait_p99_max,
       max(hold_p99) AS hold_p99_max,
       sum(over_300)::int AS over_300, sum(over_500)::int AS over_500, sum(over_800)::int AS over_800,
       sum(over_1200)::int AS over_1200, sum(over_2000)::int AS over_2000,
       sum(saturation_events)::int AS saturation, sum(pool_busy_ms)::int AS pool_busy_ms,
       sum(connect_errors)::int AS connect_errors,
       sum(request_ok)::int AS ok, sum(request_4xx)::int AS r4, sum(request_5xx)::int AS r5,
       sum(cold_starts)::int AS cold_starts, sum(auth_calls)::int AS auth_calls,
       max(auth_p99) AS auth_p99_max, sum(auth_errors)::int AS auth_errors,
       count(*)::int AS rows,
       count(*) FILTER (WHERE max_flush_gap_ms > 120000)::int AS partial_rows
FROM gymos.db_acquisition_stats
WHERE ($1::timestamptz IS NULL OR hour >= $1)
GROUP BY caller, route
ORDER BY acquisitions DESC
LIMIT 5000`;

const {rows} = await pool.query(sql, [since]);
if (!rows.length) {
  console.log('no rows yet: the recorder flushes once a minute from a request path');
} else {
  console.log('caller  route  acq  p99wait  p99hold  >300  >500  >800  >1200  >2000  sat  poolbusy_s  conn_err  ok  4xx  5xx  cold  auth_n  auth_p99  auth_err  partial');
  for (const r of rows) {
    const pct = (n) => (r.acquisitions ? `${Math.round((n / r.acquisitions) * 100)}%` : '-');
    console.log([
      r.caller, r.route, r.acquisitions, `${r.wait_p99_max ?? '-'}ms`, `${r.hold_p99_max ?? '-'}ms`,
      pct(r.over_300), pct(r.over_500), pct(r.over_800), pct(r.over_1200), pct(r.over_2000),
      r.saturation, Math.round((r.pool_busy_ms ?? 0) / 1000), r.connect_errors,
      r.ok, r.r4, r.r5, r.cold_starts, r.auth_calls, `${r.auth_p99_max ?? '-'}ms`, r.auth_errors,
      `${r.partial_rows}/${r.rows}`,
    ].join('  '));
  }
  console.log('\nRead it like this: the budget is the column where the refusal share is small enough that no');
  console.log('legitimate request is refused. A high >1200 with low saturation means the pool is queueing;');
  console.log('high saturation with low >1200 means the pool is busy but nobody waits long enough to matter.');
  console.log('partial_rows over 120000 ms of flush gap means that hour is not a complete sample.');
}

const samples = await pool.query('SELECT count(*)::int AS n FROM gymos.db_acquisition_samples WHERE ($1::timestamptz IS NULL OR hour >= $1)', [since]);
console.log(`\nslowest samples kept: ${samples.rows[0].n}`);
await pool.end();
