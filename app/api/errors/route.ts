import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getPool } from '../../lib/database';
import { context, reply } from '../../lib/server-workspace';
import { notifyOwnerTelegram } from '../../lib/owner-telegram';
import { consumeAuthRateLimit } from '../../lib/auth-rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Where the error reporter posts. One small row per distinct failure per build; a
 * repeat bumps the count. The club's daily cap applies to NEW failures only, so a
 * single broken build can add a handful of rows and then stop, while a failure that
 * is already known keeps counting.
 */
const MAX_BODY = 8192;
const MAX_NEW_PER_CLUB_PER_DAY = Math.max(1, Number(process.env.GYMOS_ERRORS_NEW_PER_DAY || 15) || 15);
const ALERT_WINDOW_MINUTES = 30;
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || process.env.NEXT_DEPLOYMENT_ID || '';

const body = z
  .object({
    screen: z.string().max(120).optional(),
    message: z.string().trim().min(1).max(300),
    stack: z.string().max(2000).optional(),
    kind: z.enum(['error', 'rejection']).default('error'),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

const fingerprintOf = (screen: string, message: string, kind: string) =>
  createHash('sha256').update([kind, screen, message].join('\u0000')).digest('hex').slice(0, 40);

export async function POST(request: Request) {
  // A reporter on the sign-in page has no session, so this route has to stay public. It gets a
  // budget instead of a login: a client can file sixty failures a minute, and the shared limiter
  // caps an address at thirty per fifteen minutes as well. Over budget answers 429 with the wait,
  // and a limiter outage answers 503 rather than silently letting the writes through.
  const budget = await consumeAuthRateLimit('app-errors', request, '', 60, 60_000);
  if (!budget.allowed) {
    // reply() carries the no-store and sniffing headers; the wait goes on top of them.
    const response = reply({ error: budget.outage ? 'unavailable' : 'limit' }, budget.outage ? 503 : 429);
    response.headers.set('Retry-After', String(Math.max(1, budget.retryAfter)));
    return response;
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply({ error: 'limit' }, 413);
  let parsed: z.infer<typeof body>;
  try {
    parsed = body.parse(JSON.parse(raw));
  } catch {
    return reply({ error: 'invalid' }, 400);
  }
  // A reporter on the sign-in page has no club and no session; that is a normal
  // case, not a refusal, so the failure is filed against the public bucket.
  let tenant = '';
  let owner = '';
  try {
    const ctx = await context();
    if (ctx) {
      tenant = ctx.tenantId;
      owner = ctx.owner;
    }
  } catch {
    /* unauthenticated or a closed trial: still worth recording */
  }
  const screen = (parsed.screen || '/').slice(0, 120);
  const kind = tenant ? (screen.startsWith('/member') ? 'member' : 'staff') : 'public';
  const fingerprint = fingerprintOf(screen, parsed.message, parsed.kind);
  const bucket = String(Math.floor(Date.now() / (ALERT_WINDOW_MINUTES * 60000)));

  const client = await getPool().connect();
  try {
    const inserted = await client.query(
      `INSERT INTO gymos.app_errors(tenant_id,owner_id,kind,screen,build,message,stack,fingerprint)
       SELECT $1,$2,$3,$4,$5,$6,$7,$8
       WHERE (SELECT count(*) FROM gymos.app_errors WHERE tenant_id=$1 AND first_seen >= date_trunc('day',now())) < $9
       ON CONFLICT (tenant_id,fingerprint,build) DO UPDATE SET hits=app_errors.hits+1,last_seen=now()
       RETURNING hits,(xmax=0) AS fresh`,
      [tenant, owner, kind, screen, BUILD, parsed.message, parsed.stack ?? '', fingerprint, MAX_NEW_PER_CLUB_PER_DAY],
    );
    const row = inserted.rows[0] as { hits: number; fresh: boolean } | undefined;
    if (!row) return reply({ ok: true, capped: true }, 204);
    // A service worker that cannot update leaves people on an old build, so it is recorded and
    // counted like anything else - but it is the browser's own retry loop rather than a page
    // failure, so it does not ring the owner's phone. It stays on /platform/errors, and a run of
    // them after a fix is still a signal someone can see.
    // Only the transient one: a worker whose update fails because the browser's copy is in an
    // invalid state is the browser retrying by itself. A worker that cannot register at all, or an
    // update that fails for any other reason, is a real failure and still rings the owner.
    const quiet = /Failed to update a ServiceWorker for scope .*The object is in an invalid state/i.test(parsed.message);
    if (row.fresh && !quiet) {
      // One owner line per club per window, claimed by a colliding insert so two
      // simultaneous failures cannot both send.
      const claim = await client.query(
        `INSERT INTO gymos.app_error_alerts(tenant_id,bucket) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1`,
        [tenant, bucket],
      );
      if (claim.rowCount) {
        await notifyOwnerTelegram('خطأ جديد في التطبيق / New app error', {
          club: tenant || 'public',
          screen,
          build: BUILD.slice(0, 12) || 'unknown',
          message: parsed.message.slice(0, 80),
        });
      }
    }
    return reply({ ok: true });
  } catch {
    return reply({ error: 'unavailable' }, 503);
  } finally {
    client.release();
  }
}
