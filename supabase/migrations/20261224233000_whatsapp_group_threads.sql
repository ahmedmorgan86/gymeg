-- Group messages get a thread of their own, and the sender inside a group is kept as it arrived.
--
-- WhatsApp addresses a message inside a group with the group's id in `from` and a linked id
-- (`@lid`) for whoever wrote it. A linked id is not a phone number and is never turned into one
-- here: it is stored exactly as it came, and shown as a member of the group rather than as a
-- number nobody owns.
--
-- Nothing existing is rewritten. Every column added below is either nullable or carries a
-- constant default, so no row is touched and the tables are not rewritten.

-- Who wrote a message inside a group, and the name WhatsApp sent for them if it sent one.
-- NULL for a private chat, and NULL on every row written before this migration.
ALTER TABLE gymos.whatsapp_messages ADD COLUMN IF NOT EXISTS sender_ref text;
ALTER TABLE gymos.whatsapp_messages ADD COLUMN IF NOT EXISTS sender_name text;

-- What a thread is. A group thread is not a member and must never be answered by a rule, so the
-- kind is a column the code reads rather than a string it parses out of display_phone.
-- Every thread that exists today is a direct one, which is what the default says.
ALTER TABLE gymos.whatsapp_inbox ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'direct';

-- Added NOT VALID first and validated after, so checking the rows that already exist takes a lock
-- that does not stop writes: inbound recording keeps running while it validates.
ALTER TABLE gymos.whatsapp_inbox DROP CONSTRAINT IF EXISTS whatsapp_inbox_kind_check;
ALTER TABLE gymos.whatsapp_inbox ADD CONSTRAINT whatsapp_inbox_kind_check
  CHECK (kind IN ('direct', 'group')) NOT VALID;
ALTER TABLE gymos.whatsapp_inbox VALIDATE CONSTRAINT whatsapp_inbox_kind_check;

-- Rollback, in full:
--   ALTER TABLE gymos.whatsapp_inbox DROP CONSTRAINT IF EXISTS whatsapp_inbox_kind_check;
--   ALTER TABLE gymos.whatsapp_inbox DROP COLUMN IF EXISTS kind;
--   ALTER TABLE gymos.whatsapp_messages DROP COLUMN IF EXISTS sender_name;
--   ALTER TABLE gymos.whatsapp_messages DROP COLUMN IF EXISTS sender_ref;
-- Rolling back loses which threads are groups and who wrote inside them; the messages themselves
-- stay. The old code reads none of these columns, so a rollback after the deploy would need the
-- code reverted with it.
