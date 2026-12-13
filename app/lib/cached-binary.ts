import {createHash} from 'node:crypto';

/**
 * Cache headers for an authenticated binary body (a member photo, a product photo).
 *
 * These routes used to answer `private, no-store` and hand back the whole image every time, so a
 * page that shows twenty members re-downloaded twenty photos on every visit and every refresh. The
 * bodies are identical between requests, so the ETag makes the repeat a 304 with no body, and the
 * five-minute window keeps the browser from asking again while a person moves around the app.
 *
 * `private` on purpose: the response is behind a session, so no shared cache may keep it. The
 * window is deliberately short: a photo that was just changed has to appear without a hard reload,
 * and five minutes is the most a member should ever wait to see their own new picture.
 */
export const BINARY_CACHE_CONTROL = 'private, max-age=300, stale-while-revalidate=60';

export function binaryEtag(data: Uint8Array): string {
  return '"' + createHash('sha256').update(data).digest('hex') + '"';
}

/** True when the request already holds this exact body, in which case only a 304 is owed. */
export function ifNoneMatch(request: Request, etag: string): boolean {
  const header = request.headers.get('if-none-match');
  if (!header) return false;
  return header.split(',').some((candidate) => {
    const value = candidate.trim();
    return value === etag || value === '*' || (value.startsWith('W/') && value.slice(2) === etag);
  });
}

/** A binary response that browsers may reuse, with a conditional-request short circuit. */
export function cachedBinary(request: Request, data: Uint8Array, type: string): Response {
  const etag = binaryEtag(data);
  const headers: Record<string, string> = {
    ETag: etag,
    'Cache-Control': BINARY_CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (ifNoneMatch(request, etag)) return new Response(null, {status: 304, headers});
  // Typed as a byte view for the hash; the runtime body is the same bytes the old route sent.
  return new Response(data as unknown as BodyInit, {status: 200, headers: {...headers, 'Content-Type': type}});
}
