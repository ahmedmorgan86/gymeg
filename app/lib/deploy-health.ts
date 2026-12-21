// Whether this host is serving the head of main, and the owner alert when it is not.
//
// gymeg.com is served by the standby mirror, which pulls main every ten minutes and rebuilds.
// Nothing on the host noticed when that pull stopped: the site keeps answering, so every uptime
// check stayed green while people were looking at an older build. The only staleness check lived
// in a GitHub schedule, and GitHub throttles a frequent schedule down to a few runs a day, so a
// stopped pull could go unnoticed for hours.
//
// This runs from inside the site, on the health request the monitor already makes, and raises the
// owner alert on the existing path when the build this host serves falls behind main. No outside
// service and no scheduler of its own: the host that would be stale is the host that reports it.
//
// What it can and cannot tell apart: a host that serves an older build is either not pulling or
// not building, and from inside the site those look the same, so the alert names both. The
// distinction needs the pull script's own log, which is not on this host.

const REPO = 'ahmedmorgan86/gymeg';
const THROTTLE_MS = 10 * 60 * 1000;
const STALE_MINUTES = 30;
const ALERT_URL = 'https://gymeg.com/api/internal/uptime-alert';

export type DeployHealth = {
  build: string | null;
  main: string | null;
  lagMinutes: number | null;
  state: 'current' | 'stale' | 'unknown';
  checkedAt: string;
};

let lastCheck = 0;
let lastHealth: DeployHealth | null = null;

/** The commit this process was built from, published the same way /api/version publishes it. */
export function ownBuild() {
  return process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_SHA || process.env.NEXT_DEPLOYMENT_ID || null;
}

async function readMain(): Promise<{ sha: string; committedAt: number } | null> {
  const token = process.env.GYMEG_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? '';
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, {
      headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { sha?: string; commit?: { committer?: { date?: string } } };
    const sha = body.sha ?? '';
    const committedAt = Date.parse(body.commit?.committer?.date ?? '');
    if (!/^[0-9a-f]{40}$/.test(sha) || !Number.isFinite(committedAt)) return null;
    return { sha, committedAt };
  } catch {
    return null;
  }
}

/** One read of the two commits. Never throws: an unreachable GitHub is "unknown", not "stale". */
export async function checkDeployHealth(now = Date.now()): Promise<DeployHealth> {
  const build = ownBuild();
  const main = await readMain();
  const checkedAt = new Date(now).toISOString();
  if (!main || !build) return { build, main: main?.sha ?? null, lagMinutes: null, state: 'unknown', checkedAt };
  const lagMinutes = Math.max(0, Math.round((now - main.committedAt) / 60000));
  const current = build.startsWith(main.sha.slice(0, 12)) || main.sha.startsWith(build.slice(0, 12));
  return { build, main: main.sha, lagMinutes, state: current ? 'current' : 'stale', checkedAt };
}

async function raiseAlert(minutes: number, build: string, main: string) {
  const secret = process.env.CRON_SECRET ?? '';
  if (!secret) return;
  try {
    await fetch(ALERT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'deploy', reason: 'stale', minutes, build, main }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // The alert path must never turn a healthy site red.
  }
}

/** Runs at most once every ten minutes. Call it fire-and-forget from the health route. */
export async function deployHealthTick(now = Date.now()) {
  if (now - lastCheck < THROTTLE_MS) return lastHealth;
  lastCheck = now;
  const health = await checkDeployHealth(now);
  lastHealth = health;
  if (health.state === 'stale' && health.lagMinutes !== null && health.lagMinutes >= STALE_MINUTES) {
    await raiseAlert(health.lagMinutes, health.build ?? '', health.main ?? '');
  }
  return health;
}

export function lastDeployHealth() {
  return lastHealth;
}
