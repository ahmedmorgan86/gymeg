import { sessionFingerprint } from '../../lib/session-fingerprint';
import { serverAuth } from '../../lib/auth';
import { singleFlight } from '../../lib/single-flight';
import { publicOrigin } from '../../lib/public-origin';
import { loginCredentials } from '../../lib/login-errors';
import { passwordRuleProblem } from '../../lib/password-rule';
import { notifyOwnerTelegram } from '../../lib/owner-telegram';
import { sameOrigin } from '../../lib/server-workspace';
import { consumeAuthRateLimit } from '../../lib/auth-rate-limit';
import { getPool } from '../../lib/database';

export const dynamic = 'force-dynamic';

// Does this address already have an account? Asked of our own database before anything is sent.
// Supabase Auth answers a duplicate sign-up in more than one shape, and on the live project a
// confirmed address came back as a plain success with a "confirmation sent" message — a false
// confirmation for someone who already has an account, plus a "new account signup" alert to the
// platform owner for an account that was never created (18 December 2026). The check is the
// reliable path; the provider's own answer is still handled below as a second line.
async function emailAlreadyRegistered(email: string) {
  try {
    const row = await getPool().query('select gymos.auth_email_exists($1) as exists', [email]);
    return Boolean((row.rows[0] as { exists?: boolean } | undefined)?.exists);
  } catch (error) {
    // A check that cannot run must not stop a real person from registering; the provider's answer
    // and the identity count below still catch the duplicate. Only the message is logged.
    console.warn('[register] email check failed', error instanceof Error ? error.message.slice(0, 120) : 'unknown');
    return false;
  }
}
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 4096) return reply({ error: 'invalid' }, 413);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return reply({ error: 'invalid' }, 400); }
    const credentials = loginCredentials(parsed);
    const name = (parsed as { name?: unknown } | null)?.name;
    if (!credentials || typeof name !== 'string' || !name.trim() || name.length > 100) return reply({ error: 'invalid' }, 400);
    if (passwordRuleProblem(credentials.password)) return reply({ error: 'password_rule' }, 400);
    const limit = await consumeAuthRateLimit('session:register', request, credentials.email, 5);
    if (limit.outage) { const response = reply({ error: 'connection' }, 503); response.headers.set('Retry-After', String(limit.retryAfter)); return response; }
    if (!limit.allowed) { const response = reply({ error: 'rate_limit' }, 429); response.headers.set('Retry-After', String(limit.retryAfter)); return response; }
    if (await emailAlreadyRegistered(credentials.email)) return reply({ error: 'email_exists' }, 409);
    const fingerprint = sessionFingerprint(credentials.email, name);
    const outcome = await singleFlight('register|' + fingerprint, 15_000, async () => {
      const auth = await serverAuth();
      const result = await auth.auth.signUp({ ...credentials, name: name.trim(), redirectTo: new URL('/auth/callback', publicOrigin(request)).href });
      if (result.error) {
        // An address that already has an account is an answer, not a failure:
        // the screen names it and points at sign-in and password reset, and no
        // "new account signup" alert goes out because nothing was created.
        // The provider has used more than one shape for this answer across versions, so every
        // field it can arrive in is read. The shape is logged with codes only — never the
        // address — so a new one is recognised instead of silently becoming "could not sign in".
        const failure = result.error as { code?: string; status?: number; message?: string; error_code?: string };
        const existing = failure.code === 'email_exists' || failure.code === 'user_already_exists'
          || failure.error_code === 'user_already_exists'
          || /already (been )?registered|already exists/i.test(failure.message ?? '');
        if (existing) return { status: 409, body: { error: 'email_exists' } };
        console.warn('[register] signup failed', JSON.stringify({ code: failure.code ?? null, status: failure.status ?? null, errorCode: failure.error_code ?? null }));
        return { status: failure.status === 503 ? 503 : 400, body: { error: failure.status === 503 ? 'connection' : 'auth_failed' } };
      }
      // Supabase reports a duplicate sign-up as a success whose user carries no identity at all.
      // That is the same answer as above: nothing was created, so nothing is announced.
      const identities = (result.data as { user?: { identities?: unknown[] } } | null)?.user?.identities;
      if (Array.isArray(identities) && identities.length === 0) return { status: 409, body: { error: 'email_exists' } };
      await notifyOwnerTelegram('new account signup', { name: name.trim() });
      return { status: 200, body: { ok: true } };
    }, (value) => value.status === 200);
    return reply(outcome.body, outcome.status);
  } catch { return reply({ error: 'connection' }, 503); }
}
