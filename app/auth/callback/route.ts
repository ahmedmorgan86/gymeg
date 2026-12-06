import { serverAuth } from '../../lib/auth';
import { publicOrigin } from '../../lib/public-origin';

export const dynamic = 'force-dynamic';

// Email-confirmation style callback: the only accepted code is a genuine
// Firebase ID token (verified with revocation checks inside
// exchangeCodeForSession). Garbage codes redirect back to sign-in with a
// generic error and never set a cookie.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  // Supabase email links carry token_hash + type (signup confirmation,
  // recovery). Verified at the auth server; failures redirect like bad codes.
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');
  if (tokenHash && type) {
    try {
      const auth = await serverAuth();
      const { data, error } = await auth.auth.verifyEmailToken(tokenHash, type);
      if (!error && data.session) {
        // Recovery links land on the new-password form (the verified session
        // authorizes the update); confirmations land signed-in on /clubs.
        const destination = type === 'recovery' ? '/auth/action?mode=resetPassword' : '/clubs';
        return Response.redirect(new URL(destination, origin), 303);
      }
    } catch {
      // Fall through to the failure redirect.
    }
  }
  const code = url.searchParams.get('code') ?? '';
  if (code) {
    try {
      const auth = await serverAuth();
      const { data, error } = await auth.auth.exchangeCodeForSession(code);
      if (!error && data.session) {
        return Response.redirect(new URL('/clubs', origin), 303);
      }
      // A link opened on another device gets its own explanation, distinct
      // from a genuinely invalid or superseded code.
      if (error && 'code' in error && error.code === 'pkce_verifier_missing') {
        return Response.redirect(new URL('/sign-in?error=confirmation_same_browser', origin), 303);
      }
    } catch {
      // Fall through to the failure redirect.
    }
  }
  return Response.redirect(new URL('/sign-in?error=confirmation', origin), 303);
}
