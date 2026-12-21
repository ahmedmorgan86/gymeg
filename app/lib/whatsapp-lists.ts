// One page of any of the WhatsApp lists: the club inbox, the send log, the audit trail.
//
// Each of these used to be a fixed `ORDER BY <time> DESC LIMIT n` with no way past the n:
// a club with more conversations, more sends or more audit rows than the cap simply could not
// see the rest. They page by cursor now (see keyset-cursor): the row's own timestamp and id,
// newest first, so the next page reads the rows after the last one seen and never shifts when
// a row is written between two requests.
import { formatKeysetCursor, parseKeysetCursor } from './keyset-cursor.ts';

export type ListPage<T> = { rows: T[]; more: boolean; next: string | null };

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> };

/**
 * The newest page of one list, plus the cursor for the page below it. `table`, `select` and
 * `at` are code constants, never request values, and are checked here so a future caller
 * cannot turn them into an injection point.
 */
export async function readListPage<T extends { id: string }>(
  db: Queryable,
  q: { table: string; select: string; owner: string; branch: string; at: string; size: number; before?: string | null }
): Promise<ListPage<T>> {
  if (!/^gymos\.[a-z_]+$/.test(q.table)) throw new Error('readListPage: table must be a gymos table constant');
  if (!/^[a-z_]+$/.test(q.at)) throw new Error('readListPage: the timestamp column must be a column constant');
  if (!/^[a-z_, ]+$/i.test(q.select)) throw new Error('readListPage: the select list must be a column list constant');
  const size = Math.max(1, Math.floor(q.size));
  const cursor = parseKeysetCursor(q.before ?? null);
  // One row more than the page says whether anything is below it, without a second query.
  const rows = (await db.query(
    `SELECT ${q.select} FROM ${q.table}
      WHERE owner_id=$1 AND branch=$2
        AND ($3::timestamptz IS NULL OR (${q.at},id) < ($3::timestamptz,$4::text))
      ORDER BY ${q.at} DESC, id DESC LIMIT ${size + 1}`,
    [q.owner, q.branch, cursor ? cursor.at : null, cursor ? cursor.id : null]
  )).rows as T[];
  const more = rows.length > size;
  // The extra row is the oldest of the window and belongs to the next page, not this one.
  const page = more ? rows.slice(0, size) : rows;
  const last = page[page.length - 1] as (T & Record<string, unknown>) | undefined;
  const at = last?.[q.at];
  const next = more && last && at ? formatKeysetCursor({ at: at as string | Date, id: last.id }) : null;
  return { rows: page, more, next };
}
