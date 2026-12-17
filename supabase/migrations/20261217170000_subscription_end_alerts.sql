-- One row per "this club's subscription has ended" alert that actually reached the
-- platform owner. Keyed by the club and the exact end date, so a reactivation followed by
-- a second expiry alerts again, and a repeated run on the same expiry does not.
-- Operational metadata only (club id, the end date it ended on); no member or payment data.
CREATE TABLE IF NOT EXISTS gymos.subscription_end_alerts (
  tenant_id uuid NOT NULL,
  ends_at timestamptz NOT NULL,
  alerted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, ends_at)
);
GRANT SELECT, INSERT ON gymos.subscription_end_alerts TO gymos_app;
