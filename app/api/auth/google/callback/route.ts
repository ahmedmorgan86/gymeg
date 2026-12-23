import { cookies } from 'next/headers';
import { serverAuth } from '../../../../lib/auth';
import { authBackend } from '../../../../lib/auth-backend';
import { isHandoffClient, createHandoff, handoffReturnPath } from '../../../../lib/mobile-handoff.ts';
import { publicOrigin } from '../../../../lib/public-origin';
import { getChatGPTUser } from '../../../../chatgpt-auth';
import { loginRefusal } from '../../../../lib/login-gate';

export const dynamic = 'force-dynamic';

// Google OAuth callback: exchanges the authorization code for a Google ID
// token, signs it into Firebase Authentication (accounts:signInWithIdp,
// creating the Firebase user on first sign-in), then sets the same
// gymos_session cookie the email/password flow uses.
const fail = (origin: string, code: string) =>
  Response.redirect(new URL('/sign-in?error=' + code, origin), 303);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const store = await cookies();
  const saved = store.get('gymos_google_state')?.value;
  const savedNonce = store.get('gymos_google_nonce')?.value;
  // The flow cookies are consumed only after the callback proves it belongs
  // to the flow they guard: a stray or bogus callback must not destroy a
  // pending sign-in from this browser.
  if (!code || !state || !saved || !savedNonce) return fail(origin, 'google_failed');
  const [savedState, savedTarget, savedClient, savedChallenge] = saved.split('.');
  if (!savedState || savedState !== state) return fail(origin, 'google_failed');
  store.delete('gymos_google_state');
  store.delete('gymos_google_nonce');
  const target = savedTarget === 'p' ? '/platform' : '/clubs';
  // Android shells: the state cookie carries the client tag and the app's
  // handoff challenge from the flow start. Both must be present together;
  // a partial or malformed pair is not a handoff flow.
  const handoff = savedClient !== undefined || savedChallenge !== undefined;
  const handoffClient = handoff && isHandoffClient(savedClient) && savedChallenge ? savedClient : null;
  if (handoff && !handoffClient) return fail(origin, 'google_failed');

  const clientId = process.env.GYMEG_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GYMEG_GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail(origin, 'google_unavailable');
  const redirectUri = new URL('/api/auth/google/callback', origin).href;

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) return fail(origin, 'google_failed');
    const tokens = await tokenResponse.json() as { id_token?: string };
    if (!tokens.id_token) return fail(origin, 'google_failed');

    // Supabase backend: the Google ID token is exchanged at the auth server
    // directly (id_token grant); no Firebase web API key is involved.
    if (authBackend() === 'supabase') {
      const auth = await serverAuth();
      if (handoffClient) {
        // System-browser flow: no cookie here (this response lands in Chrome,
        // not the WebView). The validated session is stored behind a
        // single-use code and the app claims it through the App Link
        // redirect plus its verifier at the exchange endpoint. Neither the
        // code nor the session ever appears in logs.
        const result = await auth.auth.signInWithIdTokenForHandoff('google', tokens.id_token, savedNonce);
        if (result.error || !result.data.sessionValue) {
          return fail(origin, result.error && 'code' in result.error && result.error.code === 'email_not_confirmed' ? 'email_not_confirmed' : 'google_failed');
        }
        const handoffUser = await getChatGPTUser();
        const handoffRefusal = handoffUser ? await loginRefusal(handoffUser) : null;
        if (handoffRefusal) { await auth.auth.signOut({ scope: 'local' }); return fail(origin, handoffRefusal); }
        const code = await createHandoff(result.data.sessionValue, handoffClient, savedChallenge as string);
        const handoffUrl = new URL(handoffReturnPath(handoffClient), origin);
        handoffUrl.searchParams.set('client', handoffClient);
        handoffUrl.searchParams.set('code', code);
        return Response.redirect(handoffUrl, 303);
      }
      const result = await auth.auth.signInWithIdToken('google', tokens.id_token, savedNonce);
      if (result.error || !result.data.session) {
        return fail(origin, result.error && 'code' in result.error && result.error.code === 'email_not_confirmed' ? 'email_not_confirmed' : 'google_failed');
      }
      // The same licence gate as the password sign-in: Google is not a way around a closed club.
      const googleUser = await getChatGPTUser();
      const googleRefusal = googleUser ? await loginRefusal(googleUser) : null;
      if (googleRefusal) { await auth.auth.signOut({ scope: 'local' }); return fail(origin, googleRefusal); }
      return Response.redirect(new URL(target, origin), 303);
    }

    const apiKey = process.env.FIREBASE_WEB_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) return fail(origin, 'google_unavailable');
    const firebaseResponse = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        postBody: 'id_token=' + encodeURIComponent(tokens.id_token) + '&providerId=google.com',
        requestUri: redirectUri,
        returnSecureToken: true,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!firebaseResponse.ok) return fail(origin, 'google_failed');
    const firebaseResult = await firebaseResponse.json() as { idToken?: string };
    if (!firebaseResult.idToken) return fail(origin, 'google_failed');

    const auth = await serverAuth();
    const result = await auth.auth.signInWithFirebaseToken(firebaseResult.idToken);
    if (result.error || !result.data.session) {
      return fail(origin, result.error && 'code' in result.error && result.error.code === 'email_not_confirmed' ? 'email_not_confirmed' : 'google_failed');
    }
    const legacyUser = await getChatGPTUser();
    const legacyRefusal = legacyUser ? await loginRefusal(legacyUser) : null;
    if (legacyRefusal) { await auth.auth.signOut({ scope: 'local' }); return fail(origin, legacyRefusal); }
    return Response.redirect(new URL(target, origin), 303);
  } catch {
    return fail(origin, 'google_failed');
  }
}
