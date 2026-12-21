/**
 * Whether this request is being served by an origin that is not the data origin.
 *
 * The fallback host (Vercel) stopped receiving writes when production moved to the
 * Oracle box's Postgres, so its app must never render: a staff member acting on
 * days-old records with no warning is worse than a plain maintenance page. The
 * decision lives here, apart from the middleware, so it can be tested directly
 * instead of only through a browser.
 */

const PASSTHROUGH: RegExp[] = [
  /^\/_next\//,
  /^\/api\/health$/,
  /^\/api\/version$/,
  /^\/maintenance$/,
  /^\/favicon\.ico$/,
  /^\/icons\//,
  /^\/downloads\//,
  /^\/voices\//,
  /^\/manifest\.json$/,
  /^\/sw\.js$/,
  /^\/member-sw\.js$/,
];

export function isStaleOrigin(env: {vercel?: string | undefined; allowStale?: string | undefined}): boolean {
  if (env.vercel !== '1') return false;
  if (env.allowStale === '1') return false;
  return true;
}

/** True when this path may be answered by the stale origin as itself. */
export function servesFromStaleOrigin(pathname: string, env: {vercel?: string | undefined; allowStale?: string | undefined}): boolean {
  if (!isStaleOrigin(env)) return false;
  for (const pattern of PASSTHROUGH) if (pattern.test(pathname)) return false;
  return true;
}
