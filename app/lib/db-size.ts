// The free plan allows 0.5 GB per project. There is no room to take a dump,
// run a migration or let the nightly backup write beside the live data once the
// database is close to that ceiling, so the number belongs on the health route
// where it is read every few minutes rather than on a dashboard nobody opens.
export const DB_FREE_TIER_BYTES = 500 * 1024 * 1024;
/** Above this share of the free tier, the health payload says so. */
export const DB_WARN_SHARE = 0.7;

export type DbSize = {
  bytes: number;
  limitBytes: number;
  usedPercent: number;
  warning: boolean;
};

export function dbSize(bytes: number): DbSize {
  const safe = Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes) : 0;
  const usedPercent = Math.round((safe / DB_FREE_TIER_BYTES) * 1000) / 10;
  return {
    bytes: safe,
    limitBytes: DB_FREE_TIER_BYTES,
    usedPercent,
    warning: safe >= DB_FREE_TIER_BYTES * DB_WARN_SHARE,
  };
}
