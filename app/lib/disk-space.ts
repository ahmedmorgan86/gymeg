import { statfs } from 'node:fs/promises';

// The database is self-hosted on the Oracle box since 2026-12-16, so the 0.5 GB
// Supabase ceiling and its egress quota stopped applying (Always Free gives 200 GB of
// block storage and 10 TB of outbound data a month). What actually stops this database
// is the disk filling up: Postgres refuses writes and the site goes down. So the health
// route measures free disk space, at the thresholds the owner set on 19 Dec 2026:
// a warning under 15% free, danger under 7%.
export const DISK_WARN_FREE_SHARE = 0.15;
export const DISK_DANGER_FREE_SHARE = 0.07;

export type DiskSpace = {
  path: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  freePercent: number;
  level: 'ok' | 'warning' | 'danger';
};

// Free means free to this process, which is bavail and not bfree: the root reserve is
// not space Postgres can write into. Used is counted against the whole filesystem, so
// total = used + free holds only up to that reserve.
export function diskSpace(path: string, stats: { blocks: number; bsize: number; bfree: number; bavail: number }): DiskSpace {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const totalBytes = Math.round(safe(stats.blocks) * safe(stats.bsize));
  const freeBytes = Math.round(safe(stats.bavail) * safe(stats.bsize));
  const usedBytes = Math.round(Math.max(0, safe(stats.blocks) - safe(stats.bfree)) * safe(stats.bsize));
  const freePercent = totalBytes > 0 ? Math.round((freeBytes / totalBytes) * 1000) / 10 : 0;
  // Compared against whole percentages: 0.07 * 100 is 7.000000000000001 in binary
  // floating point, and a share of exactly 7% would otherwise read as danger.
  const dangerAt = Math.round(DISK_DANGER_FREE_SHARE * 100);
  const warnAt = Math.round(DISK_WARN_FREE_SHARE * 100);
  const level: DiskSpace['level'] = totalBytes <= 0
    ? 'ok'
    : freePercent < dangerAt
      ? 'danger'
      : freePercent < warnAt
        ? 'warning'
        : 'ok';
  return { path, totalBytes, usedBytes, freeBytes, freePercent, level };
}

/** The filesystem to watch: the container's own root, or whatever the host names. */
export function diskPath() {
  return process.env.GYMEG_DISK_PATH || '/';
}

/** Null when the filesystem cannot be read: a health route reports, it does not throw. */
export async function readDiskSpace(path = diskPath()): Promise<DiskSpace | null> {
  try {
    const s = await statfs(path);
    return diskSpace(path, { blocks: Number(s.blocks), bsize: Number(s.bsize), bfree: Number(s.bfree), bavail: Number(s.bavail) });
  } catch {
    return null;
  }
}
