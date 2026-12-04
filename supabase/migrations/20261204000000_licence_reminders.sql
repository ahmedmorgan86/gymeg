-- One row per licence expiry reminder that was sent, so a repeated run on the
-- same day cannot notify the owner twice. Operational metadata only (tenant id,
-- day step and date); it carries no member or payment data.
CREATE TABLE IF NOT EXISTS gymos.licence_reminders (
  tenant_id uuid NOT NULL,
  days integer NOT NULL,
  sent_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, days, sent_on)
);
GRANT SELECT, INSERT ON gymos.licence_reminders TO gymos_app;
