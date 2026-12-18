-- The inbox reads one page of a conversation by keyset: newest first, cursor on (created_at, id).
-- The existing whatsapp_messages_inbox_idx stops at created_at, so the id tiebreak would be a
-- filter on every page instead of part of the seek.
--
-- Created CONCURRENTLY: the incremental runner applies each migration file outside a wrapping
-- transaction (scripts/migrate.mjs), which is what CONCURRENTLY requires, and a plain build on the
-- live table would hold a write lock for the whole index build.
CREATE INDEX CONCURRENTLY IF NOT EXISTS whatsapp_messages_inbox_keyset_idx
  ON gymos.whatsapp_messages (owner_id, inbox_id, created_at DESC, id DESC);
