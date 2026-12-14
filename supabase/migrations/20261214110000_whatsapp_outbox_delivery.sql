-- What the phone said about an automated WhatsApp message, as opposed to what the
-- provider accepted. The outbox already records that the send was accepted ('sent');
-- these two columns record the delivery receipt that arrives later on the WPP webhook,
-- so a club can see delivered and read instead of guessing. Additive only.
ALTER TABLE gymos.whatsapp_outbox ADD COLUMN IF NOT EXISTS delivery_status text;
ALTER TABLE gymos.whatsapp_outbox ADD COLUMN IF NOT EXISTS delivery_updated_at timestamptz;

-- Receipts arrive by provider message id, which the worker writes on the row when the
-- send succeeds, so that is the lookup the webhook does.
CREATE INDEX IF NOT EXISTS whatsapp_outbox_provider_id
  ON gymos.whatsapp_outbox(owner_id, provider_id)
  WHERE provider_id IS NOT NULL;
