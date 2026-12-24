import {z} from 'zod';
import QRCode from 'qrcode';
import {administrator, context, readSpace, reply, sameOrigin} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {consentLinkPath, newConsentNonce, signConsentLink} from '../../lib/consent-link';
import {publicOrigin} from '../../lib/public-origin';

/**
 * The manager's control for a member's one-tap consent link: show it, and revoke it.
 *
 * GET issues the link the first time and then keeps handing back the same one, because the
 * token is signed rather than stored: the only thing that changes it is the nonce on the
 * member's record. POST revoke replaces that nonce, which kills every link already printed
 * or shown as a QR, and the next GET mints a fresh one.
 */
const bodySchema = z.object({memberId: z.string().min(1).max(120), branch: z.string().min(1).max(120), action: z.enum(['revoke'])}).strict();

function find(state: {members: {id: string; branch: string; demo?: boolean; archived?: boolean; consentNonce?: string; consentAnsweredNonce?: string}[]}, memberId: string, branch: string) {
  return state.members.find((m) => m.id === memberId && m.branch === branch && !m.demo && !m.archived);
}

export async function GET(request: Request) {
  try {
    const ctx = await context();
    if (!ctx || !(await administrator(ctx))) return reply({error: 'forbidden'}, 403);
    const url = new URL(request.url);
    const memberId = url.searchParams.get('memberId') ?? '';
    const branch = url.searchParams.get('branch') ?? '';
    if (!memberId || !branch) return reply({error: 'invalid'}, 400);
    const current = await readSpace(ctx.owner);
    const member = find(current.state, memberId, branch);
    if (!member) return reply({error: 'notFound'}, 404);
    if (member.consentNonce) {
      const token = signConsentLink({owner: ctx.owner, branch, member: memberId, nonce: member.consentNonce});
      return reply(await link(publicOrigin(request), token));
    }
    const nonce = newConsentNonce();
    const next = structuredClone(current.state);
    const m = find(next, memberId, branch)!;
    m.consentNonce = nonce;
    if (!(await persistSpace(ctx.owner, current, next))) return reply({error: 'conflict'}, 409);
    const token = signConsentLink({owner: ctx.owner, branch, member: memberId, nonce});
    return reply(await link(publicOrigin(request), token));
  } catch (error) {
    // The first version swallowed the cause and answered "unavailable", which told nobody
    // anything: the link simply never appeared and the club could not collect a consent. The
    // cause goes to the server log with the top of its stack, and the caller gets a plain 500.
    console.error('member_consent_link_failed', {
      method: 'GET',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? (error.stack ?? '').split('\n').slice(0, 5).join('\n') : '',
    });
    return reply({error: 'internal'}, 500);
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({error: 'origin'}, 403);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({error: 'invalid'}, 415);
    const ctx = await context();
    if (!ctx || !(await administrator(ctx))) return reply({error: 'forbidden'}, 403);
    const raw = await request.text();
    if (raw.length > 2048) return reply({error: 'limit'}, 413);
    const body = bodySchema.parse(JSON.parse(raw));
    const current = await readSpace(ctx.owner);
    const member = find(current.state, body.memberId, body.branch);
    if (!member) return reply({error: 'notFound'}, 404);
    const next = structuredClone(current.state);
    const m = find(next, body.memberId, body.branch)!;
    delete m.consentNonce;
    delete m.consentAnsweredNonce;
    if (!(await persistSpace(ctx.owner, current, next))) return reply({error: 'conflict'}, 409);
    return reply({ok: true});
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) return reply({error: 'invalid'}, 400);
    console.error('member_consent_link_failed', {
      method: 'POST',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? (error.stack ?? '').split('\n').slice(0, 5).join('\n') : '',
    });
    return reply({error: 'internal'}, 500);
  }
}

// The link and the QR of the same link: the desk can print the code or hand over the URL.
async function link(origin: string, token: string) {
  const href = new URL(consentLinkPath(token), origin).toString();
  const qr = await QRCode.toDataURL(href, {margin: 1, width: 336, errorCorrectionLevel: 'M'});
  return {url: href, qr};
}
