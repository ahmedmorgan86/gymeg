-- Incidents for the public status page (/status). The checks that already run write
-- here: /api/health records a state change to unavailable, /api/internal/uptime-alert
-- records the slow case it is told about, and the first healthy /api/health call
-- afterwards closes the open incident. No second monitoring tool is added.
--
-- One incident is open at a time: the site is either serving or it is not, and a
-- partial unique index enforces that without any application-level locking.
CREATE TABLE IF NOT EXISTS gymos.service_incidents (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,
  detail text NOT NULL DEFAULT '',
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS service_incidents_one_open ON gymos.service_incidents((true)) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS service_incidents_recent ON gymos.service_incidents(started_at DESC);
REVOKE ALL ON gymos.service_incidents FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gymos.service_incidents TO gymos_app;
GRANT USAGE,SELECT ON SEQUENCE gymos.service_incidents_id_seq TO gymos_app;
