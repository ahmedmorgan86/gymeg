import { sessionCookieOptions } from './auth-backend.ts';

/**
 * Carry the recovery session onto a redirect we build ourselves.
 *
 * A route handler that returns its own `Response.redirect` does not always keep the cookies the
 * auth client wrote into the request's cookie store, and a recovery session that is lost on the
 * way to the new-password form is a password nobody can reset: the form posts `action:'update'`,
 * finds no session, and tells the person their link is invalid when it was fine. The value comes
 * from the store the exchange just wrote, so this only ever repeats the cookie the server already
 * decided to set; an empty value adds nothing.
 */
export function carrySessionCookie(response: Response, cookieValue: string | undefined): Response {
  if (!cookieValue) return response;
  const parts = [
    `gymos_session=${cookieValue}`,
    `Path=${sessionCookieOptions.path ?? '/'}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (sessionCookieOptions.secure !== false) parts.push('Secure');
  if (typeof sessionCookieOptions.maxAge === 'number') parts.push(`Max-Age=${sessionCookieOptions.maxAge}`);
  // A Response built by Response.redirect has immutable headers, so the cookie goes on a copy.
  const headers = new Headers(response.headers);
  headers.append('Set-Cookie', parts.join('; '));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
