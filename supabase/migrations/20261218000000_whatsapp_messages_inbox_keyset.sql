-- The inbox reads one page of a conversation by keyset: newest first, cursor on (created_at, id).
-- The existing whatsapp_messages_inbox_idx stops at created_at, so the id tiebreak would be a
-- filter on every page instead of part of the seek.
--
-- On a live table create it CONCURRENTLY, outside a transaction, or the write lock is held for
-- the whole build:
--   CREATE INDEX CONCURRENTLY IF NOT EXISTS whatsapp_messages_inbox_keyset_idx
--     ON gymos.whatsapp_messages (owner_id, inbox_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS whatsapp_messages_inbox_keyset_idx
  ON gymos.whatsapp_messages (owner_id, inbox_id, created_at DESC, id DESC);
