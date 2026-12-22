// One place decides what a session cookie carries.
//
// The browser cookie, the staff WebView cookie and the Android handoff exchange all
// issue the same gymos_session, and two of them built the attribute list by hand while
// checking NODE_ENV - which this box does not set, so all three went out without Secure
// on a site served only over HTTPS. A flag list copied three times is three chances to
// forget one, so the list is built here and nowhere else.
export const SESSION_COOKIE_NAME = 'gymos_session';

// Session cookies live for 5 days on both the stored payload and the browser; the
// Supabase access token inside is rotated by refresh long before that.
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 5;

// Keyed off an explicit deployment flag, not NODE_ENV: this box runs with NODE_ENV
// unset, so the Secure flag was silently off on a site served only over HTTPS.
// NODE_ENV also switches the database guard in database.ts, so flipping it to fix a
// cookie would have refused this box's own loopback database in the same move.
// GYMEG_SECURE_COOKIES=1 is the one thing that says "this deployment is HTTPS-only".
export function sessionCookieSecure(): boolean {
  return process.env.GYMEG_SECURE_COOKIES === '1' || process.env.NODE_ENV === 'production';
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: sessionCookieSecure(),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/** The Set-Cookie parts, for the places that copy the header into a WebView. */
export function sessionCookieParts(cookieValue: string): string[] {
  return [
    `${SESSION_COOKIE_NAME}=${cookieValue}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    ...(sessionCookieSecure() ? ['Secure'] : []),
  ];
}
