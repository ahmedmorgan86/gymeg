-- WhatsApp linking by phone number: the number to link and the 8-character code WhatsApp shows for it.
ALTER TABLE gymos.whatsapp_provider_connections ADD COLUMN IF NOT EXISTS pairing_phone text;
ALTER TABLE gymos.whatsapp_provider_connections ADD COLUMN IF NOT EXISTS pairing_code text;
ALTER TABLE gymos.whatsapp_provider_connections ADD COLUMN IF NOT EXISTS pairing_code_expires_at timestamptz;
