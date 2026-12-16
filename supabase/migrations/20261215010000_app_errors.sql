-- Error board: what actually broke, in which club, on which screen and build, instead
-- of a screenshot on WhatsApp. Written by the tiny client reporter in
-- app/lib/error-reporter.ts through POST /api/errors; read only by the platform
-- owner's screen (/platform/errors). Additive: no existing table is altered.
--
-- This is a platform operational log, like commercial_audit, not club data: it holds
-- no member records, only a screen name, a build and the error text, and its rows are
-- read across clubs by the platform owner. It therefore carries no owner RLS policy;
-- access is limited to the runtime role, and the read path is gated by
-- platformAuthority before a row is returned.
CREATE TABLE IF NOT EXISTS gymos.app_errors (
  id bigserial PRIMARY KEY,
  tenant_id text NOT NULL DEFAULT '',
  owner_id text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'public',
  screen text NOT NULL,
  build text NOT NULL DEFAULT '',
  message text NOT NULL,
  stack text NOT NULL DEFAULT '',
  fingerprint text NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
-- One row per distinct failure in a build. A repeat bumps hits instead of inserting,
-- which is what keeps one bad build from flooding the table or the club's daily cap.
CREATE UNIQUE INDEX IF NOT EXISTS app_errors_identity ON gymos.app_errors(tenant_id, fingerprint, build);
CREATE INDEX IF NOT EXISTS app_errors_worst ON gymos.app_errors(hits DESC, last_seen DESC);
CREATE INDEX IF NOT EXISTS app_errors_recent ON gymos.app_errors(last_seen DESC);

-- One owner Telegram line per club per window, claimed by an insert that collides,
-- so repeated failures inside the window cannot send a second message.
CREATE TABLE IF NOT EXISTS gymos.app_error_alerts (
  tenant_id text NOT NULL DEFAULT '',
  bucket text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id, bucket)
);

REVOKE ALL ON gymos.app_errors,gymos.app_error_alerts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gymos.app_errors,gymos.app_error_alerts TO gymos_app;
GRANT USAGE,SELECT ON SEQUENCE gymos.app_errors_id_seq TO gymos_app;
