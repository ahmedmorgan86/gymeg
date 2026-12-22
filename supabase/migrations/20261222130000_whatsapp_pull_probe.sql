-- A live probe for the WhatsApp worker's pull.
--
-- /api/health could not answer "is the pull running every 15 seconds or every 5 minutes": the
-- worker keeps no log of its own and the egress counter records roughly 15% of requests. One row
-- per pull answers it directly, and the row is pruned to the last hour by the pull itself.
CREATE TABLE IF NOT EXISTS gymos.whatsapp_pull_probe (at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS whatsapp_pull_probe_at_idx ON gymos.whatsapp_pull_probe (at DESC);
GRANT SELECT, INSERT, DELETE ON gymos.whatsapp_pull_probe TO gymos_app;
