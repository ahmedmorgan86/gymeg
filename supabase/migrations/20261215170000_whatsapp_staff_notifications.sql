-- Staff alert for an inbound WhatsApp message that needs a person.
--
-- One row per thread per ten-minute window, written when the router hands a message to a person
-- and no rule answered it. The row is the queue; a small drain sends it through the push paths
-- that already exist and marks it sent. Nothing in the row is message content: the alert says a
-- message is waiting, never what it says or who sent it.

CREATE TABLE IF NOT EXISTS gymos.whatsapp_staff_notifications (
  owner_id text NOT NULL,
  id text NOT NULL,
  branch text NOT NULL,
  inbox_id text NOT NULL,
  -- The ten-minute bucket the message fell in. Part of the key, so a burst in one window is one
  -- alert even when two webhook deliveries race.
  window_start timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, inbox_id, window_start)
);

CREATE INDEX IF NOT EXISTS whatsapp_staff_notifications_pending_idx
  ON gymos.whatsapp_staff_notifications (owner_id, created_at)
  WHERE sent_at IS NULL;

ALTER TABLE gymos.whatsapp_staff_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.whatsapp_staff_notifications FORCE ROW LEVEL SECURITY;
REVOKE ALL ON gymos.whatsapp_staff_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.whatsapp_staff_notifications TO gymos_app;
DROP POLICY IF EXISTS whatsapp_staff_notifications_scope ON gymos.whatsapp_staff_notifications;
CREATE POLICY whatsapp_staff_notifications_scope ON gymos.whatsapp_staff_notifications TO gymos_app
  USING (owner_id = current_setting('app.gym_owner', true) OR current_setting('app.messaging_worker', true) = '1')
  WITH CHECK (owner_id = current_setting('app.gym_owner', true) OR current_setting('app.messaging_worker', true) = '1');
