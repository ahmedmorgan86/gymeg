/**
 * The sales desk's database side. Everything here runs under the sales scope setting, so the
 * policies in supabase/migrations/20261215120000_sales_desk.sql decide what a request can see.
 */
import { createHash } from 'node:crypto';
import { getPool } from './database';
import { copyForPosition, decideNextSends, seedMismatches, type DueSend, type SalesContact, type SalesSend, type SalesContactState } from './sales-cadence';
import { SALES_SEED } from './sales-seed';

export const SALES_BRANCH = 'sales';

type Row = Record<string, unknown>;
type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Row[]; rowCount: number | null }> };

/** Runs `work` with app.sales_scope set to the owner, which is the only key the sales policies accept. */
export async function withSalesScope<T>(owner: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = (await getPool().connect()) as unknown as Client & { release: () => void };
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.sales_scope', $1, true)", [owner]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * The tenant whose WhatsApp line carries the desk, resolved by the database rather than guessed:
 * the one club with a wppconnect session row. Null when that is ambiguous, so the desk refuses
 * instead of picking a club.
 */
export async function salesScopeOwner(): Promise<string | null> {
  const { rows } = await getPool().query('SELECT gymos_sales.scope_owner() AS owner');
  const owner = rows[0]?.owner;
  return owner ? String(owner) : null;
}

/** Loads the seeded population once; idempotent. */
export async function ensureSeeded(owner: string) {
  return withSalesScope(owner, (client) => seedPopulation(client, owner));
}

/** The seed assertion on its own, for the enable switch. */
export async function assertSeed(owner: string): Promise<string[]> {
  return withSalesScope(owner, async (client) => {
    await ensureSettings(client, owner);
    const contacts = await readContacts(client, owner);
    const sends = await readSends(client, owner);
    return seedMismatches({ contacts, sends });
  });
}

/** The settings row must exist before it can be locked, so it is upserted, then locked by the caller. */
async function ensureSettings(client: Client, owner: string) {
  await client.query('INSERT INTO gymos_sales.sales_settings(owner_id, tenant_id) VALUES($1, $1) ON CONFLICT (owner_id) DO NOTHING', [owner]);
}

/** Loads the seeded population once. Idempotent: a second run writes nothing. */
export async function seedPopulation(client: Client, owner: string) {
  let contacts = 0;
  let sends = 0;
  for (const entry of SALES_SEED) {
    const inserted = await client.query(
      `INSERT INTO gymos_sales.sales_contacts(owner_id, id, gym_name, phone_e164, phone_hash, state, seeded_positions)
       VALUES($1, $2, $3, $4, gymos_sales.phone_digest($4), $5, $6)
       ON CONFLICT (owner_id, id) DO NOTHING
       RETURNING id`,
      [owner, entry.key, entry.gym, entry.phone, entry.state, entry.sends.length],
    );
    if (inserted.rowCount) contacts += 1;
    for (const send of entry.sends) {
      const row = await client.query(
        `INSERT INTO gymos_sales.sales_sends(owner_id, id, contact_id, position, kind, channel, seeded, sent_at, evidence)
         VALUES($1, $2, $3, $4, $5, 'browser', true, $6, $7)
         ON CONFLICT (owner_id, contact_id, position) DO NOTHING
         RETURNING id`,
        [owner, `seed:${entry.key}:${send.position}`, entry.key, send.position, send.kind, send.sentAt, send.evidence],
      );
      if (row.rowCount) sends += 1;
    }
  }
  return { contacts, sends };
}

async function readContacts(client: Client, owner: string): Promise<SalesContact[]> {
  const { rows } = await client.query(
    `SELECT id, gym_name, phone_e164, state, seeded_positions FROM gymos_sales.sales_contacts WHERE owner_id = $1 ORDER BY gym_name`,
    [owner],
  );
  return rows.map((row) => ({
    id: String(row.id),
    gymName: String(row.gym_name),
    phone: String(row.phone_e164),
    state: String(row.state) as SalesContactState,
    seededPositions: Number(row.seeded_positions),
  }));
}

async function readSends(client: Client, owner: string): Promise<SalesSend[]> {
  const { rows } = await client.query(
    `SELECT s.contact_id, s.position, s.sent_at, s.created_at, s.outbox_id, o.status AS outbox_status
       FROM gymos_sales.sales_sends s
       LEFT JOIN gymos.whatsapp_outbox o ON o.owner_id = s.owner_id AND o.id = s.outbox_id
      WHERE s.owner_id = $1
      ORDER BY s.contact_id, s.position`,
    [owner],
  );
  return rows.map((row) => ({
    contactId: String(row.contact_id),
    position: Number(row.position),
    sentAt: row.sent_at ? new Date(String(row.sent_at)).toISOString() : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    outboxId: row.outbox_id ? String(row.outbox_id) : null,
    outboxStatus: row.outbox_status ? String(row.outbox_status) : null,
  }));
}

/**
 * The sweep, run before every decision (spec §8). It never relies on the club sender's own sweep,
 * which runs at the end of runWhatsApp behind two early returns and only for the owners it visits.
 */
async function sweep(client: Client, owner: string) {
  const stale = await client.query(
    `UPDATE gymos.whatsapp_outbox
        SET status = 'unknown', error = 'delivery_unconfirmed', error_code = 'delivery_unconfirmed', updated_at = now()
      WHERE owner_id = $1 AND branch = 'sales' AND status = 'sending' AND updated_at < now() - interval '10 minutes'`,
    [owner],
  );
  const stopped = await client.query(
    `UPDATE gymos.whatsapp_outbox o
        SET status = 'cancelled',
            error = CASE WHEN c.state = 'stopped' THEN 'contact_stopped' ELSE 'contact_replied' END,
            error_code = CASE WHEN c.state = 'stopped' THEN 'contact_stopped' ELSE 'contact_replied' END,
            updated_at = now()
       FROM gymos_sales.sales_sends s
       JOIN gymos_sales.sales_contacts c ON c.owner_id = s.owner_id AND c.id = s.contact_id
      WHERE o.owner_id = $1 AND o.branch = 'sales' AND o.id = s.outbox_id
        AND o.status IN ('pending', 'sending') AND c.state <> 'active'`,
    [owner],
  );
  return { stale: stale.rowCount ?? 0, stopped: stopped.rowCount ?? 0 };
}

function sendId(owner: string, contactId: string, position: number) {
  return createHash('sha256').update(`${owner}|${contactId}|${position}`).digest('hex').slice(0, 32);
}

async function enqueue(client: Client, owner: string, item: DueSend) {
  const id = sendId(owner, item.contactId, item.position);
  const committed = await client.query(
    `INSERT INTO gymos_sales.sales_sends(owner_id, id, contact_id, position, kind, channel, seeded, outbox_id, sent_at)
     VALUES($1, $2, $3, $4, $5, 'wppconnect', false, $6, NULL)
     ON CONFLICT (owner_id, contact_id, position) DO NOTHING
     RETURNING id`,
    [owner, id, item.contactId, item.position, item.kind, id],
  );
  if (!committed.rowCount) return false;
  const contact = (await client.query('SELECT phone_e164 FROM gymos_sales.sales_contacts WHERE owner_id = $1 AND id = $2', [owner, item.contactId])).rows[0];
  if (!contact) return false;
  // ON CONFLICT DO NOTHING: without it a second tick on the same id would raise and roll the tick back.
  const queued = await client.query(
    `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, payload, provider, scheduled_at, message_type, updated_at)
     VALUES($1, $2, 'sales', $3, 'sales_followup', $4, 'pending', $5::jsonb, 'wppconnect', $6, 'sales_followup', now())
     ON CONFLICT (owner_id, id) DO NOTHING
     RETURNING id`,
    [owner, id, item.contactId, `${item.contactId}:${item.position}`, JSON.stringify({ to: String(contact.phone_e164), text: item.text }), item.scheduledAt],
  );
  return Boolean(queued.rowCount);
}

export type TickResult = { enqueued: number; mismatches: string[]; stale: number; stopped: number; enabled: boolean; due: number; lineConnected: boolean };

/** One tick: sweep, assert the seed, decide, enqueue. Idempotent by construction. */
export async function runSalesTick(owner: string, now: Date = new Date()): Promise<TickResult> {
  return withSalesScope(owner, async (client) => {
    await ensureSettings(client, owner);
    const settings = (await client.query('SELECT * FROM gymos_sales.sales_settings WHERE owner_id = $1 FOR UPDATE', [owner])).rows[0] as SalesSettingsRow | undefined;
    const swept = await sweep(client, owner);
    const contacts = await readContacts(client, owner);
    const sends = await readSends(client, owner);
    const mismatches = seedMismatches({ contacts, sends });
    const enabled = Boolean(settings?.enabled);
    // With no line connected nothing is queued: a queued row would sit pending with no session to
    // send it, and the page would show a cadence that looks started and does nothing.
    const line = (await client.query("SELECT status FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = 'sales'", [owner])).rows[0] as { status: string } | undefined;
    const lineConnected = line?.status === 'CONNECTED';
    const base = { mismatches, stale: swept.stale, stopped: swept.stopped, enabled, due: 0, lineConnected };
    if (!enabled || mismatches.length || !lineConnected) {
      await client.query('UPDATE gymos_sales.sales_settings SET last_tick_at = now() WHERE owner_id = $1', [owner]);
      return { ...base, enqueued: 0 };
    }
    const due = decideNextSends({ contacts, sends, settings: { enabled, dailyCap: Number(settings?.daily_cap ?? 20) }, now });
    let enqueued = 0;
    for (const item of due) {
      if (await enqueue(client, owner, item)) enqueued += 1;
    }
    await client.query('UPDATE gymos_sales.sales_settings SET last_tick_at = now() WHERE owner_id = $1', [owner]);
    return { ...base, enqueued, due: due.length };
  });
}

export type SalesSettingsRow = { enabled: boolean; daily_cap: number; last_tick_at: string | null; tenant_id: string };
export type SalesSessionRow = {
  provider: string; status: string; connected_phone: string | null;
  qr_data_url: string | null; qr_expires_at: string | null;
  pairing_code: string | null; pairing_code_expires_at: string | null; pairing_phone: string | null;
  last_connected_at: string | null; last_error: string | null; session_id: string;
};
export type DeskData = {
  settings: SalesSettingsRow | null;
  session: SalesSessionRow | null;
  contacts: Row[];
  sends: Row[];
  leads: Row[];
  messages: Row[];
  ignoredWeek: number;
  // The exact bodies the send path uses, read from the same module that sends them so the page
  // cannot drift from what a gym receives.
  copy: { followup: string; final: string };
};

/** Everything the page shows, in one scoped read. */
export async function readDesk(owner: string): Promise<DeskData> {
  return withSalesScope(owner, async (client) => {
    await ensureSettings(client, owner);
    const settings = ((await client.query('SELECT * FROM gymos_sales.sales_settings WHERE owner_id = $1', [owner])).rows[0] ?? null) as SalesSettingsRow | null;
    const session = ((await client.query(
      `SELECT provider, status, connected_phone, qr_data_url, qr_expires_at, pairing_code, pairing_code_expires_at,
              pairing_phone, last_connected_at, last_error, session_id
         FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = $2`,
      [owner, SALES_BRANCH],
    )).rows[0] ?? null) as SalesSessionRow | null;
    const contacts = (await client.query(
      `SELECT c.id, c.gym_name, c.phone_e164, c.state, c.seeded_positions,
              s.position, s.kind, s.sent_at, s.created_at, s.evidence, o.status AS outbox_status, o.error AS outbox_error
         FROM gymos_sales.sales_contacts c
         LEFT JOIN gymos_sales.sales_sends s ON s.owner_id = c.owner_id AND s.contact_id = c.id
         LEFT JOIN gymos.whatsapp_outbox o ON o.owner_id = s.owner_id AND o.id = s.outbox_id
        WHERE c.owner_id = $1
        ORDER BY c.gym_name, s.position`,
      [owner],
    )).rows;
    const leads = (await client.query(
      `SELECT id, contact_id, display_phone, contact_name, status, unread_count, first_message_at, last_message_at, last_body_preview
         FROM gymos_sales.sales_leads WHERE owner_id = $1 ORDER BY last_message_at DESC LIMIT 200`,
      [owner],
    )).rows;
    const messages = (await client.query(
      `SELECT lead_id, direction, body, created_at FROM gymos_sales.sales_messages
        WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 400`,
      [owner],
    )).rows;
    const ignored = (await client.query(
      `SELECT COALESCE(sum(ignored), 0)::int AS total FROM gymos_sales.sales_ignored
        WHERE owner_id = $1 AND day >= (now() AT TIME ZONE 'Africa/Cairo')::date - 6`,
      [owner],
    )).rows[0];
    return {
      settings, session, contacts, sends: contacts, leads, messages, ignoredWeek: Number(ignored?.total ?? 0),
      copy: { followup: copyForPosition(2).text, final: copyForPosition(3).text },
    };
  });
}
