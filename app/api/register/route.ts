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
type EmailAnswer = 'exists' | 'absent' | 'unknown';
async function emailAlreadyRegistered(email: string): Promise<EmailAnswer> {
  try {
    const row = await getPool().query('select gymos.auth_email_exists($1) as exists', [email]);
    return (row.rows[0] as { exists?: boolean } | undefined)?.exists ? 'exists' : 'absent';
  } catch (error) {
    // 'unknown' is not 'absent'. Answering absent here is what let a duplicate through: the
    // provider replies 200 with a confirmation message and a full identity list, so nothing
    // downstream can tell that no account was created. Only the message is logged.
    console.warn('[register] email check failed', error instanceof Error ? error.message.slice(0, 120) : 'unknown');
    return 'unknown';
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
    // Which auth service this deployment actually signs up against, and whether it confirms
    // addresses itself. The host is not a secret; the key never appears here. This line exists
    // because a success that creates nothing can only be explained by where the call went and
    // what the provider said, and neither was visible on 18 December.
    const providerHost = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').host || 'unset'; } catch { return 'invalid'; } })();
    console.info('[register] provider', JSON.stringify({ host: providerHost, autoconfirm: process.env.GOTRUE_MAILER_AUTOCONFIRM ?? 'unset' }));
    const answer = await emailAlreadyRegistered(credentials.email);
    if (answer === 'exists') return reply({ error: 'email_exists' }, 409);
    // Without the check there is no way to keep the promise the screen makes: a duplicate must
    // not send a confirmation mail or a signup alert. A person who hits this retries in a
    // moment, which is cheaper than a false confirmation for an address that already has an
    // account. The alternative — trusting the provider's answer — is what failed on 18 December.
    if (answer === 'unknown') { const response = reply({ error: 'connection' }, 503); response.headers.set('Retry-After', '30'); return response; }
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
        // The provider's own refusals keep their meaning: a rate limit is a 429 the person can
        // act on (wait, then retry), a bad password is the password rule, and anything else is
        // a 502 with the provider's code, never a 200 that promises an account that is not there.
        const rateLimited = failure.status === 429 || failure.code === 'over_email_send_rate_limit' || failure.error_code === 'over_email_send_rate_limit';
        if (rateLimited) return { status: 429, body: { error: 'rate_limited', code: failure.error_code ?? failure.code ?? 'rate_limited' } };
        if (failure.code === 'weak_password') return { status: 400, body: { error: 'password_rule' } };
        if (failure.status === 503) return { status: 503, body: { error: 'connection' } };
        return { status: 502, body: { error: 'signup_failed', code: failure.error_code ?? failure.code ?? null } };
      }
      // Last resort, not the decision: the address was absent a moment ago, so a 200 means this
      // call created the account. The identity count is still read because the provider has used
      // it to mean "duplicate" in other versions, and a 0 there is a duplicate whatever else the
      // reply says. A full identity list proves nothing either way — that is the shape that
      // reached production for an address that already existed.
      const identities = (result.data as { user?: { identities?: unknown[] } } | null)?.user?.identities;
      if (Array.isArray(identities) && identities.length === 0) return { status: 409, body: { error: 'email_exists' } };
      // A 200 from the provider is not an account. On 18 December the route answered
      // {"ok":true} while auth.users stayed empty and the provider's audit log showed no
      // signup at all, so the person waited for a confirmation mail that was never sent.
      // The screen's promise is that the account exists, so the account is what is checked
      // before the screen is told anything: no row, no success.
      const created = await emailAlreadyRegistered(credentials.email);
      if (created !== 'exists') {
        console.warn('[register] signup did not create the account', JSON.stringify({
          checked: created,
          host: providerHost,
          hasUser: Boolean((result.data as { user?: unknown } | null)?.user),
          hasSession: Boolean((result.data as { session?: unknown } | null)?.session),
        }));
        return { status: 502, body: { error: 'signup_failed' } };
      }
      // Did the provider actually send the confirmation mail? `confirmation_sent_at` is the only
      // field that says so; the screen used to promise «تم إرسال رسالة التأكيد» on every 200, and on
      // 23 December an account was created with no mail sent at all and no way to sign in
      // (`email_not_confirmed`). The reply now carries what the provider said, and the screen says
      // only that.
      const providerUser = (result.data as { user?: { confirmation_sent_at?: string | null; email_confirmed_at?: string | null } } | null)?.user;
      // GoTrue does not always echo `confirmation_sent_at` on the signUp answer even when it did
      // send the mail: on 24 December the provider's own log showed the message sent and delivered
      // while this answer carried neither field, so the screen told a brand-new owner it was not
      // sure the mail went out. A user and no error means the provider took the signup and owns the
      // mail; only a missing user is genuinely unknown.
      const confirmation = providerUser?.confirmation_sent_at ? 'sent' : providerUser?.email_confirmed_at ? 'not-needed' : providerUser ? 'requested' : 'unknown';
      console.info('[register] confirmation', JSON.stringify({ confirmation, hasUser: Boolean(providerUser) }));
      await notifyOwnerTelegram('new account signup', { name: name.trim() });
      return { status: 200, body: { ok: true, confirmation } };
    }, (value) => value.status === 200);
    return reply(outcome.body, outcome.status);
  } catch { return reply({ error: 'connection' }, 503); }
}
