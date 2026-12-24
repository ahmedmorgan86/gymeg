import { serverAuth } from '../../../lib/auth';
import { publicOrigin } from '../../../lib/public-origin';
import { loginCredentials } from '../../../lib/login-errors';
import { sameOrigin } from '../../../lib/server-workspace';
import { consumeAuthRateLimit } from '../../../lib/auth-rate-limit';

export const dynamic = 'force-dynamic';

// Resending the signup confirmation. The link a person receives can come back as
// `otp_expired` seconds after it arrives (24 December 2026: one attempt in three), and the
// screen used to answer that with "the link is wrong or expired" and nothing else. This
// route is the way back in. It never says whether the address has an account: a confirmed
// address, an unknown one and a delivery failure all answer `sent`.
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 2048) return reply({ error: 'invalid' }, 413);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return reply({ error: 'invalid' }, 400); }
    // Only the address is read here; no password is part of this request.
    const email = (parsed as { email?: unknown } | null)?.email;
    if (typeof email !== 'string' || !email.trim() || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return reply({ error: 'invalid' }, 400);
    const credentials = loginCredentials({ email, password: 'x'.repeat(8) });
    if (!credentials) return reply({ error: 'invalid' }, 400);
    const limit = await consumeAuthRateLimit('session:resend', request, credentials.email, 5);
    if (limit.outage) { const response = reply({ error: 'connection' }, 503); response.headers.set('Retry-After', String(limit.retryAfter)); return response; }
    if (!limit.allowed) { const response = reply({ error: 'rate_limit' }, 429); response.headers.set('Retry-After', String(limit.retryAfter)); return response; }
    const auth = await serverAuth();
    const result = await auth.auth.resendConfirmation(credentials.email, new URL('/auth/callback', publicOrigin(request)).href);
    if (result.error) {
      const status = result.error.status === 429 ? 429 : result.error.status && result.error.status >= 500 ? 503 : 400;
      return reply({ error: status === 429 ? 'rate_limit' : status === 503 ? 'connection' : 'resend_failed' }, status);
    }
    return reply({ sent: true });
  } catch {
    return reply({ error: 'connection' }, 503);
  }
}
