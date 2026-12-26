/**
 * The maintenance switch the owner turns on from the console.
 *
 * `proxy.ts` runs on every request and today touches no database at all, so the switch cannot be a
 * query per request: Supabase bills the bytes that leave Postgres and the proxy is the hottest path
 * on the site. The flag lives in the platform settings row and is read through this module, which
 * keeps the last answer for a few seconds.
 *
 * Fail-open is the whole point. If the row is missing, the payload has another shape, the query
 * throws, or the database does not answer inside the budget, the site stays up: a database fault
 * must never be able to close the door on every visitor.
 */
import {getPool} from './database.ts';

export type MaintenanceState = {on: boolean; since?: string; by?: string};

/** How long one answer is reused. A toggle reaches every instance within this window. */
const TTL_MS = 5000;
/** A slow settings row must not hold up a page request. Past this, fail open. */
const READ_TIMEOUT_MS = 800;

let cache: {at: number; state: MaintenanceState} | null = null;

/** Tests own the cache's lifetime; production never calls this. */
export function resetMaintenanceCache(): void {
  cache = null;
}

/** Tests replace the settings read; production never calls this. */
export function setMaintenanceReader(next: (() => Promise<MaintenanceState>) | null): void {
  reader = next ?? readMaintenance;
}

let reader: () => Promise<MaintenanceState> = readMaintenance;

/** Who is refused while the switch is on. The owner keeps the console so they can turn it off. */
export function maintenanceBlocks(state: MaintenanceState, role: string): boolean {
  return state.on && role !== 'owner';
}

export async function maintenanceState(now: number = Date.now()): Promise<MaintenanceState> {
  if (cache && now - cache.at < TTL_MS) return cache.state;
  // The guard wraps the call, not only the query inside it: a reader that throws synchronously, or a
  // future replacement that forgets its own try/catch, must still leave the site up.
  let state: MaintenanceState;
  try {
    state = await reader();
  } catch {
    state = {on: false};
  }
  cache = {at: now, state};
  return state;
}

async function readMaintenance(): Promise<MaintenanceState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const query = getPool().query('SELECT payload FROM gymos.platform_settings WHERE id=1');
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('maintenance-read-timeout')), READ_TIMEOUT_MS);
    });
    const result = (await Promise.race([query, timeout])) as {rows?: {payload?: unknown}[]};
    const payload = result.rows?.[0]?.payload as {maintenance?: {on?: unknown; since?: unknown; by?: unknown}} | undefined;
    const flag = payload?.maintenance;
    if (!flag || typeof flag !== 'object') return {on: false};
    return {
      on: flag.on === true,
      since: typeof flag.since === 'string' ? flag.since : undefined,
      by: typeof flag.by === 'string' ? flag.by : undefined,
    };
  } catch {
    return {on: false};
  } finally {
    if (timer) clearTimeout(timer);
  }
}
