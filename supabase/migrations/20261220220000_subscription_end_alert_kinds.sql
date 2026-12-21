-- The ended-subscription alert is now two alerts: grace started (the club is still
-- working) and locked (grace over, or a cancelled licence with no grace). Each kind
-- is claimed separately so the grace alert never suppresses the locked one, and a
-- repeat run of either stays quiet.
--
-- Rows written before this migration were all sent with the old "account locked"
-- wording, so they default to 'locked': those clubs are not re-alerted as locked,
-- but a club still inside its grace window does get the corrected grace alert.
ALTER TABLE gymos.subscription_end_alerts
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'locked';

ALTER TABLE gymos.subscription_end_alerts
  DROP CONSTRAINT IF EXISTS subscription_end_alerts_pkey,
  ADD PRIMARY KEY (tenant_id, ends_at, kind);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscription_end_alerts_kind_check') THEN
    ALTER TABLE gymos.subscription_end_alerts
      ADD CONSTRAINT subscription_end_alerts_kind_check CHECK (kind IN ('grace', 'locked'));
  END IF;
END $$;
