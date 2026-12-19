import {z} from 'zod';
import {administrator, context, readSpace, reply, sameOrigin} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {consentLinkPath, newConsentNonce, signConsentLink} from '../../lib/consent-link';
import {publicOrigin} from '../../lib/public-origin';
import {optInStateOf} from '../../lib/whatsapp-optin';
import {dayAt} from '../../lib/domain';

/**
 * A batch of consent requests for the members who have not answered yet.
 *
 * The club cannot ask over WhatsApp: a message is the thing being asked about, so asking that
 * way would be the exact send this record exists to gate. What the batch produces is the
 * signed link each member needs, capped so one tap cannot become a mailshot, and recorded per
 * member so the club can see who was asked and when.
 *
 * Two hard limits: BATCH_MAX links in one call, DAILY_MAX requests per club per day. A member
 * who already agreed or refused is never in the batch, and a link already issued is reused
 * rather than replaced, so a card printed yesterday still works.
 */
const BATCH_MAX = 50;
const DAILY_MAX = 300;
const bodySchema = z.object({branch: z.string().min(1).max(120), limit: z.number().int().min(1).max(BATCH_MAX).optional()}).strict();

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({error: 'origin'}, 403);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({error: 'invalid'}, 415);
    const ctx = await context();
    if (!ctx || !(await administrator(ctx))) return reply({error: 'forbidden'}, 403);
    const body = bodySchema.parse(JSON.parse((await request.text()).slice(0, 2048)));
    const limit = body.limit ?? 20;

    const current = await readSpace(ctx.owner);
    const today = dayAt(new Date().toISOString(), current.state.settings?.timezone);
    const askedToday = current.state.events.filter((e) => e.kind === 'member.whatsapp.consent.requested' && e.at.slice(0, 10) === today).length;
    const room = Math.max(0, DAILY_MAX - askedToday);
    if (room === 0) return reply({error: 'dailyCap', askedToday, dailyMax: DAILY_MAX}, 429);

    const waiting = current.state.members.filter(
      (m) => m.branch === body.branch && !m.demo && !m.archived && optInStateOf(m) === 'never',
    );
    const take = waiting.slice(0, Math.min(limit, room));

    const next = structuredClone(current.state);
    const origin = publicOrigin(request);
    const now = new Date().toISOString();
    const links: {id: string; name: string; url: string}[] = [];
    for (const member of take) {
      const m = next.members.find((x) => x.id === member.id)!;
      if (!m.consentNonce) m.consentNonce = newConsentNonce();
      const token = signConsentLink({owner: ctx.owner, branch: body.branch, member: m.id, nonce: m.consentNonce});
      links.push({id: m.id, name: m.name, url: origin + consentLinkPath(token)});
      next.events.push({id: crypto.randomUUID(), at: now, branch: m.branch, kind: 'member.whatsapp.consent.requested', subject: m.id, actor: ctx.user.userId, detail: m.name});
    }
    if (take.length && !(await persistSpace(ctx.owner, current, next))) return reply({error: 'conflict'}, 409);

    return reply({requested: links.length, waiting: waiting.length, remainingToday: room - links.length, links});
  } catch {
    return reply({error: 'invalid'}, 400);
  }
}
