/**
 * One inbound message on the sales line (branch 'sales'): a seeded gym becomes a lead with its
 * thread; anything else is dropped before storage and only counted. No auto-reply, ever.
 */
import { randomUUID } from 'node:crypto';

type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> };

const STOP = /^(stop|unsubscribe|cancel|end|إلغاء|الغاء|توقف)$/i;

export type SalesInbound = { phoneHash: string; normalized: string; msgId: string | null; bodyText: string; contactName: string };
export type SalesInboundResult = { ok: true; ignored?: true; duplicate?: true; stopped?: boolean; leadId?: string };

export async function recordSalesInbound(client: Client, owner: string, inbound: SalesInbound): Promise<SalesInboundResult> {
  const contact = (await client.query(
    'SELECT id, state FROM gymos_sales.sales_contacts WHERE owner_id = $1 AND phone_hash = $2',
    [owner, inbound.phoneHash],
  )).rows[0] as { id: string; state: string } | undefined;

  if (!contact) {
    // Content-free: one increment for the day. No phone, no hash, no body.
    await client.query(
      `INSERT INTO gymos_sales.sales_ignored(owner_id, day, ignored)
       VALUES($1, (now() AT TIME ZONE 'Africa/Cairo')::date, 1)
       ON CONFLICT (owner_id, day) DO UPDATE SET ignored = gymos_sales.sales_ignored.ignored + 1`,
      [owner],
    );
    return { ok: true, ignored: true };
  }

  const stopped = STOP.test(inbound.bodyText.trim());
  const preview = inbound.bodyText.replace(/\s+/g, ' ').slice(0, 140);
  const leadId = (await client.query(
    `INSERT INTO gymos_sales.sales_leads(owner_id, id, contact_id, phone_hash, display_phone, contact_name, status, unread_count, first_message_at, last_message_at, last_body_preview)
     VALUES($1, $2, $3, $4, $5, $6, 'replied', 1, now(), now(), $7)
     ON CONFLICT (owner_id, phone_hash) DO UPDATE
       SET contact_name = CASE WHEN excluded.contact_name <> '' THEN excluded.contact_name ELSE gymos_sales.sales_leads.contact_name END,
           unread_count = gymos_sales.sales_leads.unread_count + 1,
           last_message_at = now(),
           last_body_preview = excluded.last_body_preview,
           status = 'replied'
     RETURNING id`,
    [owner, randomUUID(), contact.id, inbound.phoneHash, inbound.normalized, inbound.contactName.slice(0, 120), preview],
  )).rows[0].id as string;

  // The sales line's own dedupe (partial unique index on provider_message_id), not the club's.
  const inserted = await client.query(
    `INSERT INTO gymos_sales.sales_messages(owner_id, id, lead_id, direction, provider_message_id, body)
     VALUES($1, $2, $3, 'inbound', $4, $5)
     ON CONFLICT (owner_id, provider_message_id) DO NOTHING
     RETURNING id`,
    [owner, randomUUID(), leadId, inbound.msgId, inbound.bodyText],
  );
  if (!inserted.rowCount) return { ok: true, duplicate: true, leadId };

  // A STOP sets the contact's own state; it must never write gymos.whatsapp_optouts, which the club
  // reads too. 'declined' and 'signed_up' are a person's decisions and are not overwritten here.
  if (stopped) {
    await client.query(
      "UPDATE gymos_sales.sales_contacts SET state = 'stopped' WHERE owner_id = $1 AND id = $2 AND state NOT IN ('declined','signed_up')",
      [owner, contact.id],
    );
  } else if (contact.state === 'active') {
    await client.query("UPDATE gymos_sales.sales_contacts SET state = 'replied' WHERE owner_id = $1 AND id = $2", [owner, contact.id]);
  }

  return { ok: true, stopped, leadId };
}
