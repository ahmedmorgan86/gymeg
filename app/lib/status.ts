import { getPool } from './database';
import { firestoreCheckHealth, isFirestorePersistence } from './firestore-db';

/**
 * What /status shows. It reads the same readiness check /api/health runs and the
 * incidents those checks recorded, and nothing else: no second monitoring tool, no
 * external probe, no extra account.
 *
 * The answer is cached for a minute in the process, so the page can be public and
 * cheap: one small read per minute per instance however many people open it.
 */
export type Incident = { kind: string; startedAt: string; endedAt: string | null; detail: string };
export type ServiceStatus = {
  state: 'operational' | 'degraded' | 'down';
  checkedAt: string;
  openIncident: Incident | null;
  incidents: Incident[];
};

const TTL_MS = 60_000;
let cached: { at: number; value: ServiceStatus } | null = null;

async function readiness(): Promise<boolean> {
  try {
    if (isFirestorePersistence()) return await firestoreCheckHealth();
    const r = await getPool().query("SELECT to_regclass('gymos.gym_states') IS NOT NULL AS ready");
    return Boolean(r.rows[0]?.ready);
  } catch {
    return false;
  }
}

async function incidents(): Promise<Incident[]> {
  try {
    const rows = (
      await getPool().query(
        `SELECT kind,started_at,ended_at,detail FROM gymos.service_incidents ORDER BY started_at DESC LIMIT 4`,
      )
    ).rows as { kind: string; started_at: string | Date; ended_at: string | Date | null; detail: string }[];
    return rows.map((row) => ({
      kind: row.kind,
      startedAt: new Date(row.started_at).toISOString(),
      endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
      detail: row.detail ?? '',
    }));
  } catch {
    return [];
  }
}

export async function readStatus(): Promise<ServiceStatus> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const ready = await readiness();
  const list = await incidents();
  const open = list.find((incident) => incident.endedAt === null) ?? null;
  const value: ServiceStatus = {
    state: ready ? (open ? 'degraded' : 'operational') : 'down',
    checkedAt: new Date().toISOString(),
    openIncident: open,
    incidents: list.filter((incident) => incident.endedAt !== null).slice(0, 3),
  };
  cached = { at: Date.now(), value };
  return value;
}
