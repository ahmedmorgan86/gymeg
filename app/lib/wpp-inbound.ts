/**
 * What an inbound WPPConnect event actually carries.
 *
 * Two things the provider does not guarantee, and that this module makes explicit:
 *
 * 1. The text is not always in `body`. A message that arrives as a caption, a link preview or a
 *    newer message shape can carry it in `content`, `text` or `caption`, sometimes nested under
 *    `message`. Reading only `body` turns a real message into an empty one, and an empty message
 *    is one no router can classify — which is exactly what happened on 15 Dec: twelve rows with
 *    an empty body and nothing to classify.
 *
 * 2. The sender is not always a phone number. WhatsApp's linked-ID addressing sends
 *    `from: "<digits>@lid"`. Stripping the domain and keeping the digits turns that id into a
 *    phone number that belongs to nobody, and the inbox shows it as one. A LID gets its own
 *    thread key and never matches a phone.
 */

export type InboundText = { text: string; source: 'body' | 'content' | 'text' | 'caption' | 'message.body' | 'message.content' | 'message.text' | 'message.caption' | 'none' };

const TEXT_KEYS = ['body', 'content', 'text', 'caption'] as const;
const MAX_TEXT = 4000;

const usable = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

/** The message text, and which key carried it. Never invents text. */
export function readInboundText(payload: Record<string, unknown> | null | undefined): InboundText {
  if (!payload || typeof payload !== 'object') return { text: '', source: 'none' };
  for (const key of TEXT_KEYS) {
    if (usable(payload[key])) return { text: payload[key].slice(0, MAX_TEXT), source: key };
  }
  const nested = payload.message;
  if (nested && typeof nested === 'object') {
    for (const key of TEXT_KEYS) {
      const value = (nested as Record<string, unknown>)[key];
      if (usable(value)) return { text: value.slice(0, MAX_TEXT), source: `message.${key}` as InboundText['source'] };
    }
  }
  return { text: '', source: 'none' };
}

export type InboundSender =
  | { kind: 'phone'; digits: string }
  | { kind: 'lid'; digits: string }
  | { kind: 'group'; digits: string }
  | { kind: 'none' };

/**
 * Who sent it. `@c.us` and a bare number are phones; `@lid` is a linked id and is never treated
 * as a phone number; `@g.us` is a group, which is a thread of its own and not a member.
 */
export function readInboundSender(raw: unknown): InboundSender {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { kind: 'none' };
  const digits = value.replace(/@[a-z.]+$/i, '').replace(/\D/g, '');
  if (!digits) return { kind: 'none' };
  if (/@lid$/i.test(value)) return { kind: 'lid', digits };
  if (/@g\.us$/i.test(value)) return { kind: 'group', digits };
  return { kind: 'phone', digits };
}

/**
 * The thread key for a sender. A phone keeps the exact digest it had before (sha256 of the
 * normalized digits), so no existing thread moves; a LID is hashed from a prefixed string so it
 * can never equal a phone's key.
 */
export function senderThreadKey(sender: InboundSender, hash: (canonical: string) => string): string | null {
  if (sender.kind === 'phone') return hash(sender.digits);
  if (sender.kind === 'lid') return hash(`lid:${sender.digits}`);
  // A group is its own thread. The prefix keeps it from ever colliding with a phone or a LID.
  if (sender.kind === 'group') return hash(`group:${sender.digits}`);
  return null;
}

/**
 * The address a reply is sent to. WPPConnect refuses a linked id addressed as a phone number
 * (`wpp_400`) and accepts the full chat id: the probe on 15 Dec 17:46Z sent to
 * `83786356273244@lid` and came back sent. A phone keeps the number it always had.
 */
export function replyAddress(sender: InboundSender, normalizedPhone: string | null): string | null {
  if (sender.kind === 'lid') return `${sender.digits}@lid`;
  if (sender.kind === 'group') return `${sender.digits}@g.us`;
  return normalizedPhone;
}

/** What the inbox shows for a thread that has no phone number. */
export function senderDisplay(sender: InboundSender): string {
  if (sender.kind === 'phone') return `+${sender.digits}`;
  if (sender.kind === 'lid') return `lid:${sender.digits}`;
  if (sender.kind === 'group') return `group:${sender.digits}`;
  return '';
}
