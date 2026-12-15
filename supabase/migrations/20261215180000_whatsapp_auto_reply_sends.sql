-- When an automatic reply was actually sent, per rule and per thread.
--
-- The thread's own `last_auto_reply_at` used to be the cooldown gate, which cost us three answers
-- in a row on 15 Dec: one sales reply stamped the thread, and the support and booking questions
-- that followed a minute later were skipped for the rule's whole cooldown. The stamp also happened
-- when the reply was *queued*, so a reply the provider rejected still bought the silence.
--
-- This table is the gate instead: one row per queued reply, marked `sent` only when the provider
-- accepted it, keyed by the rule that wrote it and the thread it went to. A failed reply leaves no
-- cooldown behind.
--
-- Nothing here is message content: the rule id, the class it answered, the outbox row and times.

CREATE TABLE IF NOT EXISTS gymos.whatsapp_auto_reply_sends (
  owner_id text NOT NULL,
  branch text NOT NULL,
  -- The outbox row this reply was queued as. One reply, one ledger row.
  outbox_id text NOT NULL,
  inbox_id text NOT NULL,
  -- The rule that wrote the reply. The cooldown is read per (thread, rule).
  rule_id text NOT NULL,
  -- The class the message was placed in when the rule answered it.
  intent text,
  status text NOT NULL DEFAULT 'pending',   -- pending | sent | failed | cancelled
  queued_at timestamptz NOT NULL DEFAULT now(),
  -- Set when the provider accepted the send. Only this column feeds a cooldown.
  sent_at timestamptz,
  failed_at timestamptz,
  error_code text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, outbox_id)
);

CREATE INDEX IF NOT EXISTS whatsapp_auto_reply_sends_cooldown_idx
  ON gymos.whatsapp_auto_reply_sends (owner_id, branch, inbox_id, rule_id, sent_at DESC)
  WHERE status = 'sent';

ALTER TABLE gymos.whatsapp_auto_reply_sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.whatsapp_auto_reply_sends FORCE ROW LEVEL SECURITY;
REVOKE ALL ON gymos.whatsapp_auto_reply_sends FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.whatsapp_auto_reply_sends TO gymos_app;
DROP POLICY IF EXISTS whatsapp_auto_reply_sends_scope ON gymos.whatsapp_auto_reply_sends;
CREATE POLICY whatsapp_auto_reply_sends_scope ON gymos.whatsapp_auto_reply_sends TO gymos_app
  USING (owner_id = current_setting('app.gym_owner', true) OR current_setting('app.messaging_worker', true) = '1')
  WITH CHECK (owner_id = current_setting('app.gym_owner', true) OR current_setting('app.messaging_worker', true) = '1');
