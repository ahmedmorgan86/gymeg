-- One row per phone-login send attempt, written before the auth provider is
-- called and before the request answers.
--
-- Two jobs: it is the durable record that an attempt happened (so a send is
-- never silently lost if the process that fired it is recycled), and it is what
-- the WhatsApp cron re-fires when an attempt is still pending long after the
-- request returned. The phone is stored because a re-fire needs it; the code
-- itself never touches this table.
CREATE TABLE IF NOT EXISTS gymos.otp_attempts (
  phone_hash text PRIMARY KEY,
  phone text NOT NULL,
  state text NOT NULL DEFAULT 'requested',
  requested_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  refires integer NOT NULL DEFAULT 0
);

ALTER TABLE gymos.otp_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.otp_attempts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS otp_attempts_app ON gymos.otp_attempts;
CREATE POLICY otp_attempts_app ON gymos.otp_attempts
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON gymos.otp_attempts TO gymos_app;

CREATE INDEX IF NOT EXISTS otp_attempts_pending ON gymos.otp_attempts (requested_at)
  WHERE state = 'requested';
