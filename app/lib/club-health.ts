import { commercialTransaction } from './commercial';
import type { ChatGPTUser } from '../chatgpt-auth';

/** One row of the platform owner's club health table. */
export type ClubHealthRow = {
  tenantId: string;
  club: string;
  lastActivity: string | null;
  quietDays: number | null;
  membersAdded: number;
  invoices: number;
  unanswered: number;
};

/**
 * Read for /platform/health: one row per club from the gymos.club_health view, worst
 * first. "Worst" is longest silence, then fewest invoices, then most unanswered
 * assistant questions, which is the order in which a club is worth a phone call.
 * Platform admins only, checked in the same transaction that reads.
 */
export async function readClubHealth(user: ChatGPTUser): Promise<ClubHealthRow[]> {
  const rows = await commercialTransaction(user, async (client, platform) => {
    if (!platform) throw new Error('forbidden');
    return (
      await client.query(
        `SELECT tenant_id,club,last_activity,members_added_7d,invoices_issued_7d,assistant_unanswered_7d,
                CASE WHEN last_activity IS NULL THEN NULL
                     ELSE floor(extract(epoch FROM (now()-last_activity))/86400)::int END AS quiet_days
           FROM gymos.club_health
          ORDER BY last_activity ASC NULLS FIRST,invoices_issued_7d ASC,assistant_unanswered_7d DESC
          LIMIT 200`,
      )
    ).rows as {
      tenant_id: string;
      club: string;
      last_activity: string | Date | null;
      quiet_days: number | null;
      members_added_7d: number;
      invoices_issued_7d: number;
      assistant_unanswered_7d: number;
    }[];
  });
  return rows.map((row) => ({
    tenantId: row.tenant_id,
    club: row.club,
    lastActivity: row.last_activity ? new Date(row.last_activity).toISOString() : null,
    quietDays: row.quiet_days === null ? null : Number(row.quiet_days),
    membersAdded: Number(row.members_added_7d),
    invoices: Number(row.invoices_issued_7d),
    unanswered: Number(row.assistant_unanswered_7d),
  }));
}
