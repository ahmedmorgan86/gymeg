-- Intent router: every inbound club message is classified before any reply is chosen, and a
-- class the router is not sure of is handed to a person instead of answered. The classifier
-- itself is app/lib/whatsapp-router.ts; this records what it decided. See docs/whatsapp-router.md.

ALTER TABLE gymos.whatsapp_messages ADD COLUMN IF NOT EXISTS intent text;
ALTER TABLE gymos.whatsapp_messages ADD COLUMN IF NOT EXISTS intent_confidence numeric(4,3);
ALTER TABLE gymos.whatsapp_inbox ADD COLUMN IF NOT EXISTS intent text;
ALTER TABLE gymos.whatsapp_inbox ADD COLUMN IF NOT EXISTS needs_human boolean NOT NULL DEFAULT false;
-- A rule answers only the classes it was written for. The default is every class, which is what
-- every rule written before the router existed carries, so no club's replies change by itself.
ALTER TABLE gymos.whatsapp_auto_replies ADD COLUMN IF NOT EXISTS intents text[] NOT NULL DEFAULT '{sales,support,booking,other}';

DO $intent$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_messages_intent_check') THEN
    ALTER TABLE gymos.whatsapp_messages ADD CONSTRAINT whatsapp_messages_intent_check
      CHECK (intent IS NULL OR intent IN ('sales','support','booking','other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_inbox_intent_check') THEN
    ALTER TABLE gymos.whatsapp_inbox ADD CONSTRAINT whatsapp_inbox_intent_check
      CHECK (intent IS NULL OR intent IN ('sales','support','booking','other'));
  END IF;
END $intent$;

-- The inbox is read as "who is waiting for a person", so that predicate is the index.
CREATE INDEX IF NOT EXISTS whatsapp_inbox_needs_human_idx
  ON gymos.whatsapp_inbox (owner_id, branch, last_message_at DESC) WHERE needs_human;
