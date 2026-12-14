import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';

/**
 * The link a member taps at reception to say yes or no to WhatsApp messages themselves.
 *
 * The token is signed, not stored: it carries the club, the branch and the member, and a
 * nonce that is kept on the member's record. Changing the nonce revokes every link already
 * handed out for that member, which is the point of having it. Nothing here writes consent;
 * the page and the route do that, with actor 'member'.
 *
 * The secret is GYMEG_CONSENT_LINK_SECRET, at least 32 characters, server-side only. A
 * missing secret throws rather than falling back to something guessable.
 */
export type ConsentLinkPayload = { owner: string; branch: string; member: string; nonce: string };

export function newConsentNonce(): string {
  return randomBytes(16).toString('base64url');
}

function linkSecret(key?: string): string {
  const secret = key ?? process.env.GYMEG_CONSENT_LINK_SECRET;
  if (!secret || secret.length < 32) throw new Error('GYMEG_CONSENT_LINK_SECRET is missing or shorter than 32 characters');
  return secret;
}

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function signConsentLink(payload: ConsentLinkPayload, key?: string): string {
  const body = encode(payload);
  const mac = createHmac('sha256', linkSecret(key)).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verifyConsentLink(token: string, key?: string): ConsentLinkPayload | null {
  const [body, mac] = String(token ?? '').split('.');
  if (!body || !mac) return null;
  const expected = createHmac('sha256', linkSecret(key)).update(body).digest('base64url');
  const given = Buffer.from(mac);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ConsentLinkPayload;
    if (!parsed || typeof parsed.owner !== 'string' || typeof parsed.branch !== 'string' || typeof parsed.member !== 'string' || typeof parsed.nonce !== 'string') return null;
    if (!parsed.owner || !parsed.branch || !parsed.member || !parsed.nonce) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function consentLinkPath(token: string): string {
  return `/consent/${encodeURIComponent(token)}`;
}
