/**
 * The branch count a published plan allows, for the sentence that reads "N branches".
 *
 * The subscription screen read `plan.limits.branches` straight from the row. A plan saved without
 * limits (a NULL jsonb column, which the table allows) made that expression throw, and a render
 * error takes the whole /clubs screen down with it - the crash reported on 21 December. The count
 * is now read through this one function, so a missing or malformed value shows 0 branches instead
 * of crashing the page. It is a label, not a permission: the server's own limit check is unchanged.
 */
export function planBranches(plan: {limits?: {branches?: unknown} | null} | null | undefined): number {
  const value = plan?.limits?.branches;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
