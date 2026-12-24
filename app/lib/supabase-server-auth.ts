import { createHash, randomBytes } from 'node:crypto';
import {ServiceUnavailable} from './service-unavailable.ts';
import type { cookies } from 'next/headers';
import { logAuthDiagnostic, sessionCookieOptions } from './auth-backend.ts';
import { decodeSession, encodeSession, SESSION_COOKIE_MAX_BYTES } from './supabase-session-codec.ts';
import { supabaseAuthBase } from './supabase-server-url.ts';

type CookieStore = Awaited<ReturnType<typeof cookies>>;

// Supabase Auth (GoTrue) provider for the fresh build. Direct REST calls with
// the publishable key only — no service/secret key and no SDK dependency.
// The publishable key is public by design; every call is subject to the
// project's auth configuration, and user verification always happens
// server-side at the auth server, never by decoding a token locally.

function supabaseConfig(): { url: string; key: string } | null {
  // The auth base, local to this box when GYMEG_SUPABASE_AUTH_URL is set: see supabase-server-url.ts.
  const url = supabaseAuthBase();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

type GoTrueResult =
  | { ok: true; status: number; json: Record<string, unknown> }
  | { ok: false; status: number; code: string | null };

async function gotrue(
  config: { url: string; key: string },
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<GoTrueResult> {
  try {
    const response = await fetch(config.url + path, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: {
        apikey: config.key,
        'content-type': 'application/json',
        ...(opts.token ? { authorization: 'Bearer ' + opts.token } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.ok) return { ok: true, status: response.status, json: json ?? {} };
    const code =
      typeof json?.error_code === 'string' ? json.error_code
      : typeof json?.error === 'string' ? json.error
      : typeof json?.code === 'string' ? json.code
      : null;
    return { ok: false, status: response.status, code };
  } catch {
    return { ok: false, status: 0, code: 'FETCH' };
  }
}

type AuthUser = { id: string; email?: string; phone?: string; is_anonymous?: boolean; user_metadata?: Record<string, unknown> };

// Shape the GoTrue user into the AuthUser the rest of the app consumes.
function toAuthUser(user: Record<string, unknown> | null): AuthUser | null {
  if (!user || typeof user.id !== 'string') return null;
  return {
    id: user.id,
    email: typeof user.email === 'string' ? user.email : undefined,
    phone: typeof user.phone === 'string' && typeof user.phone_confirmed_at === 'string' && user.phone_confirmed_at ? user.phone : undefined,
    is_anonymous: user.is_anonymous === true,
    user_metadata: user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata as Record<string, unknown> : {},
  };
}

// Mirrors the Firebase backend's email_verified gate: unconfirmed accounts
// never open a session.
function confirmedUser(user: Record<string, unknown> | undefined | null): Record<string, unknown> | null {
  if (!user || typeof user.email_confirmed_at !== 'string' || !user.email_confirmed_at) return null;
  return user;
}

const UNAVAILABLE = { message: 'Auth unavailable', status: 503 } as const;

// PKCE for email links: the default Supabase templates send the user through
// the auth server's /verify, which redirects back with a one-time code. The
// code is only exchangeable with the verifier issued here, so a leaked link
// is useless without this browser's cookie. Verifier cookies live one hour.
const pkceVerifierCookieOptions = { ...sessionCookieOptions, maxAge: 3600 };

function pkceChallenge(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}
const EMAIL_NOT_CONFIRMED = { code: 'email_not_confirmed', message: 'Email not verified', status: 403 } as const;

type SessionPayload = { access_token?: unknown; refresh_token?: unknown; user?: Record<string, unknown> };

// Validates a grant response and returns the encoded gymos_session cookie
// value without persisting it. Fails when the pair is missing or the encoded
// value would exceed the cookie budget, and refuses a session for an
// unconfirmed email. GoTrue confirms the address before granting on recovery
// links too (verify.go's recoverVerify runs before any code or tokens are
// issued), so no flow needs an unconfirmed exception.
function encodeValidatedSession(payload: SessionPayload): { value: string; access_token: string } | { error: typeof EMAIL_NOT_CONFIRMED | typeof UNAVAILABLE } | null {
  if (typeof payload.access_token !== 'string' || typeof payload.refresh_token !== 'string') return null;
  // A session is only opened for a well-formed email identity: GoTrue always
  // returns the user on a token grant, so a missing or malformed one means
  // the response is not what it claims to be.
  const user = payload.user;
  if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') {
    logAuthDiagnostic('session-cookie', null, 'MALFORMED_USER');
    return { error: UNAVAILABLE };
  }
  if (!user.email_confirmed_at) {
    return { error: EMAIL_NOT_CONFIRMED };
  }
  const value = encodeSession(payload.access_token, payload.refresh_token);
  if (value.length > SESSION_COOKIE_MAX_BYTES) {
    logAuthDiagnostic('session-cookie', null, 'OVERSIZE');
    return { error: UNAVAILABLE };
  }
  return { value, access_token: payload.access_token };
}

// Persists a validated token pair as the gymos_session cookie. Fails (no
// cookie) on the same conditions as encodeValidatedSession.
function openSession(store: CookieStore, payload: SessionPayload): { access_token: string } | { error: typeof EMAIL_NOT_CONFIRMED | typeof UNAVAILABLE } | null {
  const encoded = encodeValidatedSession(payload);
  if (!encoded || 'error' in encoded) return encoded;
  store.set('gymos_session', encoded.value, sessionCookieOptions);
  return { access_token: encoded.access_token };
}

/**
 * Fire a phone OTP without a browser session.
 *
 * The login route writes the attempt and answers at once, so a process that is
 * recycled in the moment after the answer would otherwise drop that send. The
 * WhatsApp cron picks those attempts up and calls this, once or twice, before
 * giving up and leaving the row marked failed for us to see.
 */
export async function refirePhoneOtp(phone: string): Promise<{ error: { status?: number } | null }> {
  const config = supabaseConfig();
  if (!config) return { error: { status: 503 } };
  const result = await gotrue(config, '/otp', { body: { phone, create_user: false } });
  if (!result.ok && (result.status === 429 || result.status >= 500 || result.status === 0)) {
    logAuthDiagnostic('phone-otp-refire', result.status, result.code);
    return { error: { status: result.status } };
  }
  return { error: null };
}

export function supabaseServerAuth(store: CookieStore) {
  // Cookies are read fresh on every call: a rotation by middleware or by an
  // earlier method on this same object must never leave a stale token behind.
  const readSession = () => {
    const value = store.get('gymos_session')?.value;
    return value ? { raw: value, tokens: decodeSession(value) } : { raw: undefined, tokens: null };
  };
  const readMobileToken = () => store.get('sb-token')?.value;

  async function currentUser(): Promise<AuthUser | null> {
    const config = supabaseConfig();
    if (!config) return null;
    const mobileToken = readMobileToken();
    const { tokens } = readSession();
    if (mobileToken && !tokens) {
      const mobile = await gotrue(config, '/user', { token: mobileToken });
      // A transport failure or a 5xx is the auth server being unavailable, not the user being
      // signed out: it must not reach the route as a 401, because the client answers a 401 by
      // redirecting to /sign-in and an outage would log everyone out.
      if (!mobile.ok && (mobile.status === 0 || mobile.status >= 500)) throw new ServiceUnavailable();
      // GET /user returns the raw user object, not { user }.
      return toAuthUser(mobile.ok ? confirmedUser(mobile.json) : null);
    }
    if (!tokens) return null;
    const first = await gotrue(config, '/user', { token: tokens.a });
    if (first.ok) return toAuthUser(confirmedUser(first.json));
    if (first.status === 0 || first.status >= 500) throw new ServiceUnavailable();
    // Expired or rejected access token: rotation belongs exclusively to the
    // middleware refresh boundary (middleware.ts). Rotating here would consume
    // the single-use refresh token in a context that may not be able to
    // persist the new pair, and a stale clear/set from this request could
    // clobber a concurrent request's successful rotation — races a per-request
    // cookie comparison cannot detect. Read-only and writable contexts alike
    // therefore just report "no user" and let the boundary refresh.
    return null;
  }

  return {
    auth: {
      async getUser() {
        const user = await currentUser();
        return { data: { user }, error: null };
      },

      async signInWithPassword({ email, password }: { email: string; password: string }) {
        if (!email || !password) return { data: { session: null }, error: { message: 'Invalid credentials', status: 400 } };
        const config = supabaseConfig();
        if (!config) return { data: { session: null }, error: UNAVAILABLE };
        const result = await gotrue(config, '/token?grant_type=password', { body: { email, password } });
        if (!result.ok) {
          logAuthDiagnostic('sign-in', result.status, result.code);
          if (result.status >= 500 || result.status === 0) return { data: { session: null }, error: UNAVAILABLE };
          if (result.status === 429) return { data: { session: null }, error: { message: 'Too many attempts', status: 429 } };
          if (result.code === 'email_not_confirmed') return { data: { session: null }, error: EMAIL_NOT_CONFIRMED };
          return { data: { session: null }, error: { code: 'invalid_credentials', message: 'Invalid credentials', status: 401 } };
        }
        const session = openSession(store, result.json);
        if (!session) {
          logAuthDiagnostic('sign-in-session', result.status, 'MISSING_TOKENS');
          return { data: { session: null }, error: UNAVAILABLE };
        }
        if ('error' in session) return { data: { session: null }, error: session.error };
        return { data: { session }, error: null };
      },

      // Google sign-in: the app's own OAuth flow (state cookie, code exchange
      // at Google) produces a Google ID token, exchanged here for a Supabase
      // session. Requires the Google provider enabled with this client's ID.
      async signInWithIdToken(provider: 'google', idToken: string, nonce?: string) {
        const config = supabaseConfig();
        if (!config || !idToken) return { data: { session: null }, error: UNAVAILABLE };
        // The raw nonce goes to the auth server, which hashes it and compares
        // with the nonce claim Google embedded in the ID token, binding the
        // token to this browser's authorize request.
        const result = await gotrue(config, '/token?grant_type=id_token', { body: nonce ? { provider, id_token: idToken, nonce } : { provider, id_token: idToken } });
        if (!result.ok) {
          logAuthDiagnostic('id-token-sign-in', result.status, result.code);
          if (result.status >= 500 || result.status === 0) return { data: { session: null }, error: UNAVAILABLE };
          if (result.code === 'email_not_confirmed') return { data: { session: null }, error: EMAIL_NOT_CONFIRMED };
          return { data: { session: null }, error: { message: 'Invalid credentials', status: 401 } };
        }
        const session = openSession(store, result.json);
        if (!session) {
          logAuthDiagnostic('id-token-session', result.status, 'MISSING_TOKENS');
          return { data: { session: null }, error: UNAVAILABLE };
        }
        if ('error' in session) return { data: { session: null }, error: session.error };
        return { data: { session }, error: null };
      },

      // Android system-browser sign-in: identical GoTrue exchange and
      // validation, but the session is NOT persisted as a cookie (the callback
      // runs in Chrome, not the WebView). The callback stores the returned
      // encoded value behind a single-use handoff code instead.
      async signInWithIdTokenForHandoff(provider: 'google', idToken: string, nonce?: string) {
        const config = supabaseConfig();
        if (!config || !idToken) return { data: { sessionValue: null }, error: UNAVAILABLE };
        const result = await gotrue(config, '/token?grant_type=id_token', { body: nonce ? { provider, id_token: idToken, nonce } : { provider, id_token: idToken } });
        if (!result.ok) {
          logAuthDiagnostic('id-token-sign-in', result.status, result.code);
          if (result.status >= 500 || result.status === 0) return { data: { sessionValue: null }, error: UNAVAILABLE };
          if (result.code === 'email_not_confirmed') return { data: { sessionValue: null }, error: EMAIL_NOT_CONFIRMED };
          return { data: { sessionValue: null }, error: { message: 'Invalid credentials', status: 401 } };
        }
        const encoded = encodeValidatedSession(result.json);
        if (!encoded) {
          logAuthDiagnostic('id-token-session', result.status, 'MISSING_TOKENS');
          return { data: { sessionValue: null }, error: UNAVAILABLE };
        }
        if ('error' in encoded) return { data: { sessionValue: null }, error: encoded.error };
        return { data: { sessionValue: encoded.value }, error: null };
      },

      // Firebase-backend-only entry point; the Google callback route branches
      // on authBackend() before calling it, so it never runs on Supabase.
      async signInWithFirebaseToken(_idToken: string) {
        return { data: { session: null }, error: { message: 'Invalid credentials', status: 400 } };
      },

      async signUp({ email, password, name, redirectTo }: { email: string; password: string; name: string; redirectTo?: string }) {
        const config = supabaseConfig();
        if (!config) return { data: { session: null }, error: { message: 'Registration unavailable', status: 503 } };
        // redirect_to tells the confirmation email where to send the user; it
        // must be on the project's redirect allow list. The PKCE challenge
        // makes the emailed link exchangeable only from this browser.
        const { verifier, challenge } = pkceChallenge();
        const result = await gotrue(config, '/signup' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : ''), {
          body: { email, password, data: { name }, code_challenge: challenge, code_challenge_method: 's256' },
        });
        if (!result.ok) {
          logAuthDiagnostic('sign-up', result.status, result.code);
          if (result.status >= 500 || result.status === 0) return { data: { session: null }, error: { message: 'Registration unavailable', status: 503 } };
          if (result.status === 429) return { data: { session: null }, error: { message: 'Too many attempts', status: 429 } };
          if (result.code === 'user_already_exists' || result.code === 'email_exists') return { data: { session: null }, error: { code: 'email_exists', message: 'Email already registered', status: 400 } };
          if (result.code === 'weak_password') return { data: { session: null }, error: { code: 'weak_password', message: 'Password too weak', status: 400 } };
          return { data: { session: null }, error: { message: 'Registration failed', status: 400 } };
        }
        // GoTrue answers an address that already has an account with 200 and a
        // user whose identities array is empty, so that a stranger cannot probe
        // which addresses are registered. Treated as success, the screen said
        // "confirmation sent" to an owner who then waited for a mail that never
        // comes and never learned to sign in instead. Reported as the existing
        // account it is, with the sign-in and reset paths named.
        const identities = (result.json as { user?: { identities?: unknown[] } } | null)?.user?.identities;
        if (Array.isArray(identities) && identities.length === 0) {
          return { data: { session: null }, error: { code: 'email_exists', message: 'Email already registered', status: 400 } };
        }
        // Only a successful send earns the verifier: a failed request must
        // not overwrite the cookie of an earlier in-flight link.
        store.set('gymos_pkce_verifier', verifier, pkceVerifierCookieOptions);
        // With email confirmation on, GoTrue sends the verification mail and
        // returns no session; the UI then shows the "confirmation sent" state.
        const session = openSession(store, result.json);
        if (session && 'error' in session) return { data: { session: null }, error: session.error };
        return { data: { session: session || null }, error: null };
      },

      async signOut(_options?: { scope?: string }) {
        const config = supabaseConfig();
        const { tokens } = readSession();
        const token = tokens?.a ?? readMobileToken();
        let failure: { message: string; status: number } | null = null;
        if (token) {
          if (!config) {
            failure = { message: 'Sign-out revocation unavailable', status: 503 };
          } else {
            // Global sign-out: the auth server revokes every refresh token for
            // this user, so other devices die too; then drop the local cookies.
            // Uses the freshest cookie, so a rotated access token is what gets
            // revoked. Any provider failure is reported, never masked.
            const result = await gotrue(config, '/logout?scope=global', { token, body: {} });
            if (!result.ok) {
              // 401/403 means the auth server does not recognise this token any more: the
              // session was revoked elsewhere (a global sign-out on another device), ran past
              // its refresh token, or was revoked from the project side. Signing out of a
              // session that is already gone is a success. Reporting it as a failure kept the
              // dead cookie in the browser forever, so the sign-out screen replayed the same
              // rejected call on every retry and the account could never be signed out.
              if (result.status === 401 || result.status === 403) {
                logAuthDiagnostic('sign-out-already-revoked', result.status, result.code);
              } else {
                logAuthDiagnostic('sign-out-revoke', result.status, result.code);
                failure = { message: 'Sign-out revocation failed', status: result.status >= 500 || result.status === 0 ? 503 : result.status };
              }
            }
          }
        }
        if (failure) {
          // Keep both cookies: the session is still server-side valid, and
          // discarding them would lose the ability to retry the revocation.
          return { error: failure };
        }
        store.delete('gymos_session');
        store.delete('sb-token');
        return { error: null };
      },

      // Resend the signup confirmation. 24 December 2026: a confirmation link can come back
      // `otp_expired` seconds after it arrives (one of three attempts), and until now the person
      // had no way back in: the screen said the link was wrong and stopped there. This is the
      // safety net, not a fix for the cause.
      async resendConfirmation(email: string, redirectTo?: string) {
        const config = supabaseConfig();
        if (!config) return { error: UNAVAILABLE };
        const result = await gotrue(config, '/resend', {
          body: { type: 'signup', email, email_redirect_to: redirectTo },
        });
        if (!result.ok) {
          if (result.status === 429) {
            logAuthDiagnostic('confirmation-resend', result.status, result.code);
            return { error: { message: 'Too many attempts', status: 429 } };
          }
          if (result.status >= 500 || result.status === 0) {
            logAuthDiagnostic('confirmation-resend', result.status, result.code);
            return { error: UNAVAILABLE };
          }
          return { error: { message: 'Could not resend', status: 400 } };
        }
        return { error: null };
      },

      async resetPasswordForEmail(email: string, redirectTo?: string) {
        const config = supabaseConfig();
        if (!config) return { error: UNAVAILABLE };
        const { verifier, challenge } = pkceChallenge();
        const result = await gotrue(config, '/recover' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : ''), {
          body: { email, code_challenge: challenge, code_challenge_method: 's256' },
        });
        if (!result.ok) {
          // Existence is never revealed: only throttling and provider outages
          // surface; every other failure looks like success.
          if (result.status === 429) {
            logAuthDiagnostic('password-reset', result.status, result.code);
            return { error: { message: 'Too many attempts', status: 429 } };
          }
          if (result.status >= 500 || result.status === 0) {
            logAuthDiagnostic('password-reset', result.status, result.code);
            return { error: UNAVAILABLE };
          }
          // Masked failure (no email sent): return success-shaped without
          // touching any pending link's verifier.
          return { error: null };
        }
        // Only a real send earns the verifier.
        store.set('gymos_pkce_verifier', verifier, pkceVerifierCookieOptions);
        return { error: null };
      },

      // Phone login. Supabase generates the code and calls the project's Send
      // SMS Hook, which delivers it through the club's own channel. Nothing
      // here decides how the code travels.
      async sendPhoneOtp(phone: string) {
        const config = supabaseConfig();
        if (!config) return { error: UNAVAILABLE };
        // create_user:false keeps a typo, or a stranger's number, from becoming
        // an account. Existence is never revealed: only throttling and provider
        // outages surface, every other failure looks like success.
        const result = await gotrue(config, '/otp', { body: { phone, create_user: false } });
        if (!result.ok) {
          if (result.status === 429) {
            logAuthDiagnostic('phone-otp', result.status, result.code);
            return { error: { message: 'Too many attempts', status: 429 } };
          }
          if (result.status >= 500 || result.status === 0) {
            logAuthDiagnostic('phone-otp', result.status, result.code);
            return { error: UNAVAILABLE };
          }
          return { error: null };
        }
        return { error: null };
      },

      async verifyPhoneOtp({ phone, token }: { phone: string; token: string }) {
        const config = supabaseConfig();
        if (!config) return { data: { session: null }, error: UNAVAILABLE };
        const result = await gotrue(config, '/verify', { body: { type: 'sms', phone, token } });
        if (!result.ok) {
          logAuthDiagnostic('phone-otp-verify', result.status, result.code);
          if (result.status >= 500 || result.status === 0) return { data: { session: null }, error: UNAVAILABLE };
          if (result.status === 429) return { data: { session: null }, error: { message: 'Too many attempts', status: 429 } };
          return { data: { session: null }, error: { code: 'invalid_credentials', message: 'Invalid code', status: 401 } };
        }
        const session = openSession(store, result.json);
        if (!session) return { data: { session: null }, error: UNAVAILABLE };
        if ('error' in session) return { data: { session: null }, error: session.error };
        return { data: { session }, error: null };
      },

      async updateUser(data: { password?: string }) {
        if (!data.password) return { data: { user: null }, error: { message: 'Unauthorized', status: 401 } };
        if (data.password.length < 12) return { data: { user: null }, error: { message: 'Password too short', status: 400 } };
        const user = await this.getUser();
        if (!user.data.user) return { data: { user: null }, error: { message: 'Unauthorized', status: 401 } };
        const config = supabaseConfig();
        // Read after getUser(): a rotation inside it rewrites the cookie, so a
        // token captured before could already be expired.
        const { tokens } = readSession();
        const token = tokens?.a ?? readMobileToken();
        if (!config || !token) return { data: { user: null }, error: { message: 'Update failed', status: 503 } };
        const result = await gotrue(config, '/user', { method: 'PUT', token, body: { password: data.password } });
        if (!result.ok) {
          logAuthDiagnostic('update-user', result.status, result.code);
          // A weak password is the person's answer to fix, not an outage: it has
          // to reach the form as a password rule, never as an invalid link.
          if (result.code === 'weak_password') return { data: { user: null }, error: { code: 'weak_password', message: 'Password too weak', status: 400 } };
          return { data: { user: null }, error: { message: 'Update failed', status: 503 } };
        }
        const revoked = await gotrue(config, '/logout?scope=global', { token, body: {} });
        store.delete('gymos_session');
        store.delete('sb-token');
        if (!revoked.ok) {
          logAuthDiagnostic('update-user-revoke', revoked.status, revoked.code);
          return { data: { user: null }, error: { message: 'Session revocation failed', status: 503 } };
        }
        return { data: { user: user.data.user }, error: null };
      },
      // The avatar lives in auth metadata: a 128px data URL capped at 32KB, written
      // by /api/account/avatar. It must not go through updateUser, which revokes every
      // session on this account.
      async updateAvatar(dataUrl: string | null) {
        const user = await this.getUser();
        if (!user.data.user) return { error: { message: 'Unauthorized', status: 401 } };
        const config = supabaseConfig();
        const { tokens } = readSession();
        const token = tokens?.a ?? readMobileToken();
        if (!config || !token) return { error: { message: 'Update failed', status: 503 } };
        const result = await gotrue(config, '/user', { method: 'PUT', token, body: { data: { gymos_avatar: dataUrl ?? '' } } });
        if (!result.ok) {
          logAuthDiagnostic('update-avatar', result.status, result.code);
          return { error: { message: 'Update failed', status: result.status >= 500 || result.status === 0 ? 503 : 400 } };
        }
        return { error: null };
      },

      // This is a billing contact only, not the account's verified sign-in number.
      async updateBillingPhone(phone: string) {
        const config = supabaseConfig();
        const { tokens } = readSession();
        const token = tokens?.a ?? readMobileToken();
        if (!config || !token) return false;
        const result = await gotrue(config, '/user', { method: 'PUT', token, body: { data: { gymos_billing_phone: phone } } });
        if (!result.ok) logAuthDiagnostic('update-billing-phone', result.status, result.code);
        return result.ok;
      },

      // Email confirmation / recovery links. Only explicit supported types
      // are accepted; anything else is rejected. The auth server confirms
      // the address before granting on recovery, so the normal confirmed
      // gate applies to every type.
      async verifyEmailToken(tokenHash: string, type: string) {
        const config = supabaseConfig();
        const allowedTypes = new Set(['signup', 'recovery', 'email_change', 'magiclink']);
        if (!config || !tokenHash || !allowedTypes.has(type)) return { data: { session: null }, error: { message: 'Invalid confirmation code', status: 400 } };
        const result = await gotrue(config, '/verify', { body: { token_hash: tokenHash, type } });
        if (!result.ok) {
          logAuthDiagnostic('verify-token', result.status, result.code);
          return { data: { session: null }, error: { message: 'Invalid confirmation code', status: 400 } };
        }
        const session = openSession(store, result.json);
        if (!session || 'error' in session) return { data: { session: null }, error: session && 'error' in session ? session.error : UNAVAILABLE };
        return { data: { session }, error: null };
      },

      async exchangeCodeForSession(code: string) {
        const config = supabaseConfig();
        if (!config || !code || typeof code !== 'string') return { data: { session: null }, error: { code: 'pkce_exchange_failed', message: 'Invalid confirmation code', status: 400 } };
        // No verifier means the link was opened away from the browser that
        // requested it; the pending flow stays intact and the user is told
        // to return to that browser.
        const verifier = store.get('gymos_pkce_verifier')?.value;
        if (!verifier) return { data: { session: null }, error: { code: 'pkce_verifier_missing', message: 'Confirmation link opened away from the requesting browser', status: 400 } };
        const result = await gotrue(config, '/token?grant_type=pkce', { body: { auth_code: code, code_verifier: verifier } });
        if (!result.ok) {
          // Keep the verifier: a bad or replayed callback must not destroy
          // the pending emailed flow; the user can retry the same link.
          logAuthDiagnostic('exchange-code', result.status, result.code);
          return { data: { session: null }, error: { code: 'pkce_exchange_failed', message: 'Invalid confirmation code', status: 400 } };
        }
        store.delete('gymos_pkce_verifier');
        const session = openSession(store, result.json);
        if (!session || 'error' in session) return { data: { session: null }, error: session && 'error' in session ? session.error : UNAVAILABLE };
        return { data: { session }, error: null };
      },

      // The session the exchange just wrote, for a route that builds its own redirect: the cookie
      // store belongs to this client, so the route never has to reach for next/headers.
      sessionCookieValue() {
        return store.get('gymos_session')?.value;
      },

      // Supabase-backend-only entry points; the routes branch on
      // authBackend() before calling them, so these never run on Firebase.
      // (Kept on the Firebase provider instead; see firebase-server-auth.ts.)
    },
  };
}
