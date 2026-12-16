/**
 * Retention for pre-restore recovery snapshots.
 *
 * A restore copies the whole pre-restore workspace into gymos.gym_recovery and
 * every gym_photos row into gymos.gym_recovery_photos. The policy below keeps
 * the newest snapshot unconditionally, keeps older ones newest-first while their
 * combined bytes stay under the budget, and drops anything past the age ceiling.
 *
 * The numbers are stated here so the copy in the restore panel and the code
 * cannot drift apart: the panel promises exactly this.
 */
export const RECOVERY_MAX_AGE_DAYS = 90;
export const RECOVERY_BUDGET_FLOOR_BYTES = 32 * 1024 * 1024;
export const RECOVERY_BUDGET_FACTOR = 2;

/** Budget for all snapshots of one club: max(2x its live workspace bytes, 32 MiB). */
export function recoveryBudgetBytes(liveBytes: number): number {
  const live = Number.isFinite(liveBytes) && liveBytes > 0 ? liveBytes : 0;
  return Math.max(live * RECOVERY_BUDGET_FACTOR, RECOVERY_BUDGET_FLOOR_BYTES);
}

type Queryable = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/**
 * Prune one club's snapshots. Runs inside the caller's transaction, so a restore
 * that commits can never leave an unbounded set behind, and a restore that rolls
 * back leaves the previous sets exactly as they were.
 */
export async function pruneRecoverySnapshots(client: Queryable, owner: string, keepId: string | null): Promise<number> {
  const state = await client.query('SELECT COALESCE(octet_length(payload),0)::bigint AS n FROM gymos.gym_states WHERE user_id=$1', [owner]);
  const photos = await client.query('SELECT COALESCE(SUM(octet_length(content)+9),0)::bigint AS n FROM gymos.gym_photos WHERE owner_id=$1', [owner]);
  const liveBytes = Number(state.rows[0]?.n ?? 0) + Number(photos.rows[0]?.n ?? 0);
  const pruned = await client.query('SELECT gymos.prune_recovery_sets($1,$2,$3,$4) AS removed', [
    owner,
    keepId,
    recoveryBudgetBytes(liveBytes),
    RECOVERY_MAX_AGE_DAYS,
  ]);
  return Number(pruned.rows[0]?.removed ?? 0);
}
