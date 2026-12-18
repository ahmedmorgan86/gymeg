import { sessionFingerprint } from '../../lib/session-fingerprint';
import { serverAuth } from '../../lib/auth';
import { singleFlight } from '../../lib/single-flight';
import { publicOrigin } from '../../lib/public-origin';
import { loginCredentials } from '../../lib/login-errors';
import { passwordRuleProblem } from '../../lib/password-rule';
import { notifyOwnerTelegram } from '../../lib/owner-telegram';
import { sameOrigin } from '../../lib/server-workspace';
import { consumeAuthRateLimit } from '../../lib/auth-rate-limit';

export const dynamic = 'force-dynamic';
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
    const fingerprint = sessionFingerprint(credentials.email, name);
    const outcome = await singleFlight('register|' + fingerprint, 15_000, async () => {
      const auth = await serverAuth();
      const result = await auth.auth.signUp({ ...credentials, name: name.trim(), redirectTo: new URL('/auth/callback', publicOrigin(request)).href });
      if (result.error) {
        // An address that already has an account is an answer, not a failure:
        // the screen names it and points at sign-in and password reset, and no
        // "new account signup" alert goes out because nothing was created.
        const existing = (result.error as { code?: string }).code === 'email_exists';
        if (existing) return { status: 409, body: { error: 'email_exists' } };
        return { status: result.error.status === 503 ? 503 : 400, body: { error: result.error.status === 503 ? 'connection' : 'auth_failed' } };
      }
      await notifyOwnerTelegram('new account signup', { name: name.trim() });
      return { status: 200, body: { ok: true } };
    }, (value) => value.status === 200);
    return reply(outcome.body, outcome.status);
  } catch { return reply({ error: 'connection' }, 503); }
}
