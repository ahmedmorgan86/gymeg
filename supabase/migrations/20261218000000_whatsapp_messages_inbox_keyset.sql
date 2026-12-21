-- The inbox reads one page of a conversation by keyset: newest first, cursor on (created_at, id).
-- The existing whatsapp_messages_inbox_idx stops at created_at, so the id tiebreak would be a
-- filter on every page instead of part of the seek.
--
-- Built plainly here so a fresh database and the PGlite test harness can apply this file in one
-- statement; on production it is built CONCURRENTLY by scripts/prod-indexes-apply.local.mjs, which
-- rewrites CREATE INDEX to CREATE INDEX CONCURRENTLY and runs each statement on its own.
CREATE INDEX IF NOT EXISTS whatsapp_messages_inbox_keyset_idx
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
