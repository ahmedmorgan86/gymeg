/**
 * The club's identity, in a cookie so the splash is drawn with the club's own logo on the server's
 * first byte instead of starting at "G" and swapping when the packet lands (25 December 2026).
 *
 * The cookie is written by the browser and read by the server, so it is untrusted input: a name, an
 * owner and a logo version, each bounded, and never the image itself. The logo travels as the
 * version the app already serves at /api/club-logo?v=<version>, which needs the session and not the
 * packet - a data URL is up to 1.4 MB and a cookie is 4 KB.
 */
export const BRAND_COOKIE = 'gymos-brand';

export type BrandCookie = { owner: string; name: string; logoVersion: string | null };

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
};

/** A logo version is an opaque token the app minted; anything else is dropped rather than used. */
const version = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  return /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null;
};

/** The brand a server-rendered page may draw, or null when the cookie is missing or not usable. */
export function readBrandCookie(raw: string | null | undefined): BrandCookie | null {
  if (typeof raw !== 'string' || !raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const value = parsed as Record<string, unknown>;
  const owner = clean(value.owner, 250);
  const name = clean(value.name, 120);
  if (!owner || !name) return null;
  return { owner, name, logoVersion: version(value.logoVersion) };
}

/** What the browser stores. Same three fields, nothing else. */
export function brandCookieValue(brand: BrandCookie): string {
  return JSON.stringify({ owner: brand.owner.slice(0, 250), name: brand.name.slice(0, 120), logoVersion: version(brand.logoVersion) });
}

/** The Set-Cookie value, written from the browser: readable by script, scoped to the site, no secret. */
export function brandCookieAttributes(): string {
  return ';path=/;max-age=31536000;SameSite=Lax';
}
