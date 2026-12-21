// Information only. The database moved to self-hosted Postgres on the Oracle box on
// 2026-12-16, where Always Free gives 200 GB of block storage, so the 0.5 GB Supabase
// ceiling this used to warn against is not a limit any more: a number that measures
// itself against a limit nobody has is a warning that can never be right. The health
// route reports the size and warns on free disk space instead (app/lib/disk-space.ts).
export type DbSize = { bytes: number };

export function dbSize(bytes: number): DbSize {
  return { bytes: Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes) : 0 };
}
