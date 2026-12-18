-- The inbox reads one page of a conversation by keyset: newest first, cursor on (created_at, id).
-- The existing whatsapp_messages_inbox_idx stops at created_at, so the id tiebreak would be a
-- filter on every page instead of part of the seek.
--
-- Created CONCURRENTLY: the incremental runner applies each migration file outside a wrapping
-- transaction (scripts/migrate.mjs), which is what CONCURRENTLY requires, and a plain build on the
-- live table would hold a write lock for the whole index build.
CREATE INDEX CONCURRENTLY IF NOT EXISTS whatsapp_messages_inbox_keyset_idx
  ON gymos.whatsapp_messages (owner_id, inbox_id, created_at DESC, id DESC);

-- A CONCURRENTLY build that is interrupted or fails leaves an INVALID index behind, and an
-- invalid index is still a row in pg_index: the migration would be recorded as applied while
-- every query kept doing the filter it was meant to remove. Fail loudly here instead, so the
-- next run sees the error rather than a silent slow path.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'whatsapp_messages_inbox_keyset_idx' AND NOT i.indisvalid
  ) THEN
    RAISE EXCEPTION 'whatsapp_messages_inbox_keyset_idx exists but is invalid: a CONCURRENTLY build was interrupted. Run REINDEX INDEX CONCURRENTLY whatsapp_messages_inbox_keyset_idx and re-run this migration.';
  END IF;
END $$;
