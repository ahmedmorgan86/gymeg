// The platform owner's three lists: the clubs directory, the activation requests and the
// commercial audit trail.
//
// Each of them stopped at a fixed LIMIT (500 clubs, 200 orders, 100 audit rows) with no way
// past it. They page by cursor now: the row's own timestamp and id, newest first, so the
// next page reads what follows the last row seen and a page does not shift when a club
// registers between two requests.
import { formatKeysetCursor, parseKeysetCursor } from './keyset-cursor.ts';

export type PlatformPage<T> = { rows: T[]; more: boolean; next: string | null };

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> };

async function page<T extends Record<string, unknown>>(
  db: Queryable,
  q: { sql: string; at: string; before?: string | null; size: number }
): Promise<PlatformPage<T>> {
  const size = Math.max(1, Math.floor(q.size));
  const cursor = parseKeysetCursor(q.before ?? null);
  // One row more than the page says whether anything is below it, without a second query.
  const rows = (await db.query(q.sql.replace('/*limit*/', String(size + 1)), [cursor ? cursor.at : null, cursor ? cursor.id : null])).rows as T[];
  const more = rows.length > size;
  // The extra row is the oldest of the window and belongs to the next page, not this one.
  const kept = more ? rows.slice(0, size) : rows;
  const last = kept[kept.length - 1];
  const at = last?.[q.at];
  const next = more && last && at ? formatKeysetCursor({ at: at as string | Date, id: String(last.id) }) : null;
  return { rows: kept, more, next };
}

/** The clubs directory, newest club first. A club's row is the tenant joined to its licence. */
export function readClubPage(db: Queryable, q: { before?: string | null; size: number }) {
  return page<Record<string, unknown>>(db, {
    at: 'created_at',
    before: q.before,
    size: q.size,
    sql: `SELECT t.id,t.name,t.created_at,l.* FROM gymos.tenants t JOIN gymos.tenant_licenses l ON l.tenant_id=t.id
          WHERE ($1::timestamptz IS NULL OR (t.created_at,t.id) < ($1::timestamptz,$2::text))
          ORDER BY t.created_at DESC, t.id DESC LIMIT /*limit*/`,
  });
}

/** Activation requests, newest first. */
export function readOrderPage(db: Queryable, q: { before?: string | null; size: number }) {
  return page<Record<string, unknown>>(db, {
    at: 'created_at',
    before: q.before,
    size: q.size,
    sql: `SELECT r.*,r.transfer_day::text AS transfer_day,t.name AS club_name FROM gymos.activation_requests r JOIN gymos.tenants t ON t.id=r.tenant_id
          WHERE ($1::timestamptz IS NULL OR (r.created_at,r.id) < ($1::timestamptz,$2::text))
          ORDER BY r.created_at DESC, r.id DESC LIMIT /*limit*/`,
  });
}

/** The commercial audit trail, newest first. */
export function readCommercialAuditPage(db: Queryable, q: { before?: string | null; size: number }) {
  return page<Record<string, unknown>>(db, {
    at: 'at',
    before: q.before,
    size: q.size,
    sql: `SELECT * FROM gymos.commercial_audit
          WHERE ($1::timestamptz IS NULL OR (at,id) < ($1::timestamptz,$2::text))
          ORDER BY at DESC, id DESC LIMIT /*limit*/`,
  });
}
