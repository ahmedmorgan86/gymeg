import {z} from 'zod';
import {readSpace, reply, sameOrigin} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {newConsentNonce, verifyConsentLink} from '../../lib/consent-link';
import {CONSENT_TEXT_VERSION, consentText} from '../../lib/whatsapp-consent-text';
import {consentTextHash} from '../../lib/whatsapp-consent-hash';
import {firstNameOf} from '../../lib/member-name';

/**
 * The member's own answer, from the one-tap page at reception.
 *
 * This is the same decision the member app makes in app/api/member-whatsapp/route.ts, with
 * the same guards and the same record: `whatsapp: {enabled, at, actor: 'member'}` and the
 * same consent event, so the audit line reads the same whichever door the member came
 * through. It is reachable without a session or a PIN, which is why the token has to be
 * signed and revocable, and why every failure below looks identical from outside: a bad
 * token, a revoked token and a rate-limited token all get the same body and reveal nothing
 * about the member.
 */
const bodySchema = z.object({token: z.string().min(10).max(4096), enabled: z.boolean()}).strict();

const ATTEMPTS_PER_HOUR = 10;
const attempts = new Map<string, {count: number; since: number}>();

function limited(key: string): boolean {
  const now = Date.now();
  const seen = attempts.get(key);
  if (!seen || now - seen.since > 60 * 60 * 1000) {
    attempts.set(key, {count: 1, since: now});
    return false;
  }
  seen.count += 1;
  return seen.count > ATTEMPTS_PER_HOUR;
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({error: 'unavailable'}, 400);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({error: 'unavailable'}, 400);
    const raw = await request.text();
    if (raw.length > 4096) return reply({error: 'unavailable'}, 400);
    const body = bodySchema.parse(JSON.parse(raw));

    // The token is the only thing that says who this is. Anything wrong with it stops here,
    // and the answer is the same one a rate-limited caller gets.
    const payload = verifyConsentLink(body.token);
    if (!payload) return reply({error: 'unavailable'}, 400);
    if (limited(body.token)) return reply({error: 'unavailable'}, 400);

    const current = await readSpace(payload.owner);
    const member = current.state.members.find((m) => m.id === payload.member && m.branch === payload.branch && !m.demo && !m.archived);
    if (!member || !payload.nonce) return reply({error: 'unavailable'}, 400);
    if (member.consentNonce !== payload.nonce) {
      // A token that has already been used is not an invalid link to the person holding it: they are
      // the one who used it. When the member has an answer on record, that answer is the reply - the
      // same confirmation the page showed a moment ago, instead of «اللينك ده مش صالح» (23 December 2026).
      // A token with no answer behind it is still refused the same anonymous way as any bad token.
      // One exception, and it is the reason the page sends the question back to the member: when the
      // answer on record was recorded by the club, the member's own answer was never given, so this
      // press is their first one and it is accepted (25 December 2026). The member's own answer and
      // every revoked link keep the one-tap-one-answer rule.
      const answeredHere = member.consentAnsweredNonce === payload.nonce;
      // A link the club revoked or replaced answers like any bad token: nothing about the member,
      // not even the answer on their record. The page already refuses to show a revoked link
      // anything; the route used to hand the same caller `{already, enabled, at}` and left the two
      // doors saying different things (25 December 2026).
      if (!answeredHere) return reply({error: 'unavailable'}, 400);
      if (member.whatsapp?.actor === 'member' || !member.whatsapp?.at) {
        if (member.whatsapp?.at) return reply({ok: true, already: true, enabled: member.whatsapp.enabled === true, at: member.whatsapp.at});
        return reply({error: 'unavailable'}, 400);
      }
    }

    const next = structuredClone(current.state);
    const m = next.members.find((x) => x.id === member.id)!;
    const now = new Date().toISOString();
    // What was agreed to, in the member's own language, with the club name and the sentence
    // version: a boolean cannot show which promise was accepted, and the wording will change.
    const agreed = consentText(member.waLang === 'en' ? 'en' : 'ar', firstNameOf(member.name), current.state.settings?.name?.trim() || 'GymEG');
    m.whatsapp = {enabled: body.enabled, at: now, actor: 'member', method: 'page', phone: member.phone, text: agreed, textVersion: CONSENT_TEXT_VERSION, textHash: consentTextHash(agreed)};
    // One tap, one answer: the nonce that signed this link is replaced, so the link cannot take a
    // second answer and the club issues a fresh one when the member wants to change it. The link
    // that answered is remembered, though: the person who just tapped «أيوه» refreshes and must see
    // their answer, not «اللينك ده مش صالح» (23 December audit). Any other nonce - one the club
    // revoked or superseded - is dead, so an old link lying in a WhatsApp thread shows nothing about
    // the member (24 December).
    m.consentAnsweredNonce = payload.nonce;
    m.consentNonce = newConsentNonce();
    next.events.push({id: crypto.randomUUID(), branch: m.branch, at: now, kind: 'member.whatsapp.consent', subject: m.id, actor: m.id, detail: m.name});
    // The actor is the member's own id, which the feed never prints as a raw id, so the line
    // would otherwise read with no name on it at all. The detail carries the member's name.
    if (!(await persistSpace(payload.owner, current, next))) return reply({error: 'unavailable'}, 409);
    return reply({ok: true, enabled: body.enabled, at: now});
  } catch {
    return reply({error: 'unavailable'}, 400);
  }
}
