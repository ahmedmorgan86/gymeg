// One page of a conversation: the newest messages first, read by keyset.
//
// The inbox used to read `ORDER BY created_at ASC LIMIT 100`, which is the OLDEST hundred
// messages of the thread. On any conversation longer than that the reader saw the beginning
// and never the last thing the member said. This reads the newest page and hands back a
// cursor for the messages above it, so opening a conversation always shows what was said
// last, and everything older is one click away instead of out of reach.

export const MESSAGES_PAGE = 100;

export type MessageRow = {
  id: string;
  direction: 'inbound' | 'outbound';
  provider: string;
  body: string;
  status: string;
  created_at: string | Date;
};

export type MessageCursor = { at: Date; id: string };

export type MessagePage = { messages: MessageRow[]; more: boolean; before: string | null };

/** `<created_at ISO>|<id>`: the oldest message on screen. The next page reads above it. */
export function parseMessageCursor(value: unknown): MessageCursor | null {
  if (typeof value !== 'string' || !value || value.length > 200) return null;
  const bar = value.lastIndexOf('|');
  if (bar <= 0) return null;
  const at = new Date(value.slice(0, bar));
  const id = value.slice(bar + 1);
  if (!Number.isFinite(at.getTime()) || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return null;
  return { at, id };
}

/** The cursor for a row: its own timestamp and id, which together are unique. */
export function messageCursor(row: { created_at: string | Date; id: string }): string {
  const at = row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
  return `${at.toISOString()}|${row.id}`;
}

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> };

/**
 * The newest page of one conversation, in reading order (oldest of the page first), plus the
 * cursor for the page above it. `before` comes from the previous call's `before`.
 */
export async function readMessagePage(db: Queryable, q: { owner: string; inboxId: string; branch: string; before?: string | null }): Promise<MessagePage> {
  const cursor = parseMessageCursor(q.before ?? null);
  // One row more than the page says whether anything is above it, without a second query.
  // The row comparison is the keyset: two messages can share a timestamp, the id breaks the tie.
  const rows = (await db.query(
    `SELECT id, direction, provider, body, status, created_at FROM (
       SELECT id, direction, provider, body, status, created_at
       FROM gymos.whatsapp_messages
       WHERE owner_id = $1 AND inbox_id = $2 AND branch = $3
         AND ($4::timestamptz IS NULL OR (created_at, id) < ($4::timestamptz, $5::text))
       ORDER BY created_at DESC, id DESC
       LIMIT ${MESSAGES_PAGE + 1}
     ) newest ORDER BY created_at ASC, id ASC`,
    [q.owner, q.inboxId, q.branch, cursor ? cursor.at : null, cursor ? cursor.id : null]
  )).rows as MessageRow[];
  const more = rows.length > MESSAGES_PAGE;
  // The extra row is the oldest of the window and belongs to the next page, not this one.
  const messages = more ? rows.slice(1) : rows;
  return { messages, more, before: more && messages.length ? messageCursor(messages[0]) : null };
}
