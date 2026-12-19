import { commercialTransaction } from './commercial';
import type { ChatGPTUser } from '../chatgpt-auth';

/** One row of the platform owner's error board. */
export type AppErrorRow = {
  id: string;
  club: string;
  kind: string;
  screen: string;
  build: string;
  message: string;
  stack: string;
  hits: number;
  firstSeen: string;
  lastSeen: string;
};

/**
 * Read for /platform/errors. Platform admins only: the check happens inside the
 * same transaction that reads, so a club owner can never reach another club's rows
 * by calling the page or the function.
 */
export async function readAppErrors(user: ChatGPTUser, days = 14, limit = 100): Promise<AppErrorRow[]> {
  const span = Math.max(1, Math.min(90, Math.trunc(days)));
  const rows = await commercialTransaction(user, async (client, platform) => {
    if (!platform) throw new Error('forbidden');
    return (
      await client.query(
        `SELECT e.id::text AS id,COALESCE(t.name,'') AS club,e.kind,e.screen,e.build,e.message,e.stack,e.hits,
                e.first_seen,e.last_seen
           FROM gymos.app_errors e
           LEFT JOIN gymos.tenants t ON t.id=e.tenant_id
          WHERE e.last_seen >= now() - make_interval(days => $1)
          ORDER BY e.hits DESC,e.last_seen DESC
          LIMIT $2`,
        [span, Math.max(1, Math.min(500, Math.trunc(limit)))],
      )
    ).rows as {
      id: string;
      club: string;
      kind: string;
      screen: string;
      build: string;
      message: string;
      stack: string;
      hits: number;
      first_seen: string | Date;
      last_seen: string | Date;
    }[];
  });
  return rows.map((row) => ({
    id: row.id,
    club: row.club,
    kind: row.kind,
    screen: row.screen,
    build: row.build,
    message: row.message,
    stack: row.stack,
    hits: Number(row.hits),
    firstSeen: new Date(row.first_seen).toISOString(),
    lastSeen: new Date(row.last_seen).toISOString(),
  }));
}
