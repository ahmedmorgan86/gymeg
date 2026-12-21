-- Connection acquisition statistics, for deciding whether a connection budget is viable.
--
-- Two tables, both operational: latency numbers and route names, no club data, no payloads.
-- The hourly table holds a process's RUNNING ABSOLUTE TOTAL for one hour and one (caller,
-- route); rows from different processes for the same hour are summed when read, never merged
-- in place. The samples table keeps only the slowest acquisitions of each hour so a spike can
-- be inspected without storing every request.
--
-- The app's runtime role is gymos_app and every gymos table is FORCE ROW LEVEL SECURITY, while
-- db/postgres.sql's "GRANT ... ON ALL TABLES" only covered the tables that existed when it ran.
-- A new table is therefore unwritable until it is granted and policied explicitly.
CREATE TABLE IF NOT EXISTS gymos.db_acquisition_stats(
  hour              timestamptz NOT NULL,
  process_hash      text NOT NULL,
  caller            text NOT NULL CHECK (caller IN ('route','job','stats')),
  route             text NOT NULL,
  acquisitions      integer NOT NULL DEFAULT 0,
  wait_p50          integer,
  wait_p90          integer,
  wait_p99          integer,
  wait_max          integer,
  hold_p50          integer,
  hold_p90          integer,
  hold_p99          integer,
  hold_max          integer,
  over_300          integer NOT NULL DEFAULT 0,
  over_500          integer NOT NULL DEFAULT 0,
  over_800          integer NOT NULL DEFAULT 0,
  over_1200         integer NOT NULL DEFAULT 0,
  over_2000         integer NOT NULL DEFAULT 0,
  saturation_events integer NOT NULL DEFAULT 0,
  pool_busy_ms      integer NOT NULL DEFAULT 0,
  connect_errors    integer NOT NULL DEFAULT 0,
  request_ok        integer NOT NULL DEFAULT 0,
  request_4xx       integer NOT NULL DEFAULT 0,
  request_5xx       integer NOT NULL DEFAULT 0,
  cold_starts       integer NOT NULL DEFAULT 0,
  auth_calls        integer NOT NULL DEFAULT 0,
  auth_p50          integer,
  auth_p99          integer,
  auth_errors       integer NOT NULL DEFAULT 0,
  first_seen        timestamptz NOT NULL,
  last_seen         timestamptz NOT NULL,
  flushes           integer NOT NULL DEFAULT 0,
  max_flush_gap_ms  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, process_hash, caller, route)
);

CREATE TABLE IF NOT EXISTS gymos.db_acquisition_samples(
  hour         timestamptz NOT NULL,
  process_hash text NOT NULL,
  caller       text NOT NULL,
  route        text NOT NULL,
  at           timestamptz NOT NULL,
  wait_ms      integer NOT NULL,
  hold_ms      integer,
  pool_total   integer,
  pool_idle    integer,
  pool_waiting integer,
  cold_start   boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS db_acquisition_samples_hour ON gymos.db_acquisition_samples(hour, route);

GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.db_acquisition_stats TO gymos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.db_acquisition_samples TO gymos_app;
ALTER TABLE gymos.db_acquisition_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.db_acquisition_samples ENABLE ROW LEVEL SECURITY;
-- Platform-wide operational rows: there is no owner_id to scope by, and the only content is a
-- route name and a duration. Every read of them is already scoped by hour and caller.
CREATE POLICY db_acquisition_stats_app ON gymos.db_acquisition_stats TO gymos_app
  USING (true) WITH CHECK (true);
CREATE POLICY db_acquisition_samples_app ON gymos.db_acquisition_samples TO gymos_app
  USING (true) WITH CHECK (true);
