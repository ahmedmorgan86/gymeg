import {withScope} from './database';

/** The read list is per person per branch, and it lives on the server so every device agrees. */
export type NotificationReadState = { ids: string[] };

const CAP = 500;

export async function readNotificationReads(owner: string, user: string, branch: string): Promise<string[]> {
  const rows = (await withScope(owner, (c) =>
    c.query('SELECT notice_id FROM gymos.notification_reads WHERE owner_id=$1 AND user_id=$2 AND branch=$3 ORDER BY read_at DESC LIMIT $4', [owner, user, branch, CAP])
  )).rows as { notice_id: string }[];
  return rows.map((row) => row.notice_id);
}

/**
 * Mark notices read. Only the ids the caller actually saw are added, so a client cannot
 * clear a notice it never rendered; repeats are free, and the oldest rows are trimmed so
 * one long-lived account cannot grow the table without limit.
 */
export async function markNotificationsRead(owner: string, user: string, branch: string, ids: string[]): Promise<string[]> {
  const clean = [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 200))].slice(0, 200);
  if (!clean.length) return readNotificationReads(owner, user, branch);
  await withScope(owner, async (c) => {
    await c.query(
      'INSERT INTO gymos.notification_reads(owner_id,user_id,branch,notice_id) SELECT $1,$2,$3,unnest($4::text[]) ON CONFLICT(owner_id,user_id,branch,notice_id) DO UPDATE SET read_at=now()',
      [owner, user, branch, clean]
    );
    await c.query(
      'DELETE FROM gymos.notification_reads WHERE owner_id=$1 AND user_id=$2 AND branch=$3 AND notice_id NOT IN (SELECT notice_id FROM gymos.notification_reads WHERE owner_id=$1 AND user_id=$2 AND branch=$3 ORDER BY read_at DESC LIMIT $4)',
      [owner, user, branch, CAP]
    );
  });
  return readNotificationReads(owner, user, branch);
}
