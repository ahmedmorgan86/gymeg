import {serverAuth} from '../../../lib/auth';
import {publicOrigin} from '../../../lib/public-origin';
import {carrySessionCookie} from '../../../lib/recovery-redirect';

export const dynamic = 'force-dynamic';

// The button on /auth/confirm posts here. This is the only place the token is
// spent, and it takes a deliberate POST, so a scanner that fetches the link
// (GET or HEAD) can no longer use it up.
//
// Verified against the live auth server on 24 December 2026: POST
// /auth/v1/verify with {type, token_hash} returns a full session for a
// `pkce_`-prefixed token hash without the PKCE verifier cookie, so the link
// also works from a browser other than the one that signed up.

const ALLOWED_TYPES = new Set(['signup', 'recovery', 'email_change', 'magiclink', 'invite']);

export async function POST(request: Request) {
  const origin = publicOrigin(request);
  const fail = (lang: string) =>
    Response.redirect(new URL('/auth/confirm?error=1' + (lang === 'en' ? '&lang=en' : ''), origin), 303);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('');
  }
  const tokenHash = String(form.get('token_hash') ?? '').trim();
  const type = String(form.get('type') ?? '').trim() || 'signup';
  const lang = String(form.get('lang') ?? '');

  // A cross-site form post must not be able to spend someone's link.
  const siteOrigin = new URL(origin).origin;
  const sentFrom = request.headers.get('origin');
  if (sentFrom && sentFrom !== siteOrigin) return fail(lang);
  if (!tokenHash || !ALLOWED_TYPES.has(type)) return fail(lang);

  try {
    const auth = await serverAuth();
    const {data, error} = await auth.auth.verifyEmailToken(tokenHash, type);
    if (!error && data.session) {
      const destination = type === 'recovery' ? '/auth/action?mode=resetPassword' : '/clubs';
      // The session has to arrive with the redirect, or the person lands on /clubs signed out
      // and the confirmation looks like it failed when it worked.
      return carrySessionCookie(
        Response.redirect(new URL(destination, origin), 303),
        typeof auth.auth.sessionCookieValue === 'function' ? auth.auth.sessionCookieValue() : undefined,
      );
    }
  } catch {
    // Fall through to the failure redirect; the page names the next step.
  }
  return fail(lang);
}
