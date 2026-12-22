// WAHA's inbound event, in the shape the existing WhatsApp intake already understands.
//
// The intake in app/api/whatsapp/wpp-webhook/route.ts is one pipeline - dedupe, opt-out, member
// link, classification, auto-reply, outbox - and it reads a small, fixed set of fields. Writing a
// second pipeline for WAHA would give the two bridges two sets of rules that drift apart. So this
// module translates one provider's event into the other's shape, and everything downstream is the
// same code the club number already runs today.
import {parseWahaEvent} from './waha-client.ts';

export type WppShapedInbound = {
  event: 'onmessage';
  session: string;
  id: string;
  from: string;
  fromMe: false;
  body: string;
  sender: {pushname: string};
};

/**
 * Null means "not an inbound message": an ack, a session event, a message the club itself sent
 * (`fromMe`), or an event with no session or no sender. The caller answers those with an ignore,
 * exactly as the WPP route does for an event it does not handle.
 */
export function wahaToWppInbound(payload: unknown): WppShapedInbound | null {
  const parsed = parseWahaEvent(payload);
  if (parsed.kind !== 'message') return null;
  if (parsed.fromMe) return null;
  if (!parsed.session || !parsed.from) return null;
  return {
    event: 'onmessage',
    session: parsed.session,
    id: parsed.id,
    from: parsed.from,
    fromMe: false,
    body: parsed.text,
    // WAHA carries the contact name on the event's `_data`, not on the message; the intake treats
    // an empty name as "no name" and keeps the phone, which is what the inbox shows anyway.
    sender: {pushname: ''},
  };
}
