-- WAHA is a provider the app can write, and the schema has to say so before anything writes it.
--
-- Two tables carry a provider with a closed list: the messages a bridge stored, and the connection
-- a club's number is linked on. Both knew only the three providers the app shipped with, so a WAHA
-- message would have failed the check on insert (a 503 to the bridge) and a WAHA connection could
-- not be written at all. Nothing writes 'waha' yet: this only makes the value possible.
--
-- Added NOT VALID first and validated after, so checking the rows that already exist takes a lock
-- that does not stop writes.

ALTER TABLE gymos.whatsapp_messages DROP CONSTRAINT IF EXISTS whatsapp_messages_provider_check;
ALTER TABLE gymos.whatsapp_messages ADD CONSTRAINT whatsapp_messages_provider_check
  CHECK (provider IN ('meta', 'wppconnect', 'manual', 'waha')) NOT VALID;
ALTER TABLE gymos.whatsapp_messages VALIDATE CONSTRAINT whatsapp_messages_provider_check;

ALTER TABLE gymos.whatsapp_provider_connections DROP CONSTRAINT IF EXISTS whatsapp_provider_connections_provider_check;
ALTER TABLE gymos.whatsapp_provider_connections ADD CONSTRAINT whatsapp_provider_connections_provider_check
  CHECK (provider IN ('meta', 'wppconnect', 'manual', 'waha')) NOT VALID;
ALTER TABLE gymos.whatsapp_provider_connections VALIDATE CONSTRAINT whatsapp_provider_connections_provider_check;

-- Rollback, in full:
--   ALTER TABLE gymos.whatsapp_provider_connections DROP CONSTRAINT IF EXISTS whatsapp_provider_connections_provider_check;
--   ALTER TABLE gymos.whatsapp_provider_connections ADD CONSTRAINT whatsapp_provider_connections_provider_check
--     CHECK (provider IN ('meta', 'wppconnect', 'manual')) NOT VALID;
--   ALTER TABLE gymos.whatsapp_provider_connections VALIDATE CONSTRAINT whatsapp_provider_connections_provider_check;
--   ALTER TABLE gymos.whatsapp_messages DROP CONSTRAINT IF EXISTS whatsapp_messages_provider_check;
--   ALTER TABLE gymos.whatsapp_messages ADD CONSTRAINT whatsapp_messages_provider_check
--     CHECK (provider IN ('meta', 'wppconnect', 'manual')) NOT VALID;
--   ALTER TABLE gymos.whatsapp_messages VALIDATE CONSTRAINT whatsapp_messages_provider_check;
-- The rollback only works while no row says 'waha': once a WAHA message or connection exists, the
-- narrower check cannot be validated. Roll back before any club is moved, not after.
