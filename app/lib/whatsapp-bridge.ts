// Which WhatsApp bridge is allowed to send, and whether sending is allowed at all.
//
// The club's number can end up linked to two bridges at once: WhatsApp allows several linked
// devices, so pairing it on WAHA does not necessarily kill the wppconnect session. If both stay
// alive every message goes out twice and every inbound is counted twice, which is worse than any
// single failure. So the rule is enforced twice, and neither half trusts the other:
//
//  - every outbox row carries the provider that owns it, and a worker only ever claims rows for
//    its own bridge (whatsapp_worker_claimable below is the one predicate both sides use);
//  - a row for the other bridge is left pending, never deleted and never marked failed, so it
//    drains by itself the moment that bridge becomes the active one again.
//
// WHATSAPP_BRIDGE picks the active bridge for new work and defaults to wppconnect, so deploying
// this changes nothing until someone sets it. WHATSAPP_SEND_PAUSED stops sending only: receiving
// keeps writing inbound messages, because a customer message that is dropped cannot be replayed.

export type WhatsAppBridge = 'wppconnect' | 'waha';
export const WHATSAPP_BRIDGES: readonly WhatsAppBridge[] = ['wppconnect', 'waha'];

/** The bridge new work is stamped for. Anything unrecognised falls back to the current default. */
export function activeBridge(value: string | null | undefined = process.env.WHATSAPP_BRIDGE): WhatsAppBridge {
  return value === 'waha' ? 'waha' : 'wppconnect';
}

/** The bridge a worker says it is. A worker that does not say is the active one. */
export function workerBridge(header: string | null | undefined, value: string | null | undefined = process.env.WHATSAPP_BRIDGE): WhatsAppBridge {
  return WHATSAPP_BRIDGES.includes(header as WhatsAppBridge) ? (header as WhatsAppBridge) : activeBridge(value);
}

/** Sending is paused, not the bridge: inbound messages must keep arriving. */
export function sendPaused(value: string | null | undefined = process.env.WHATSAPP_SEND_PAUSED): boolean {
  return value === '1' || value === 'true';
}

/**
 * The one rule both sides read: a worker may claim a row only when the row belongs to the
 * worker's own bridge. Rows for any other provider stay where they are.
 */
export function whatsappWorkerClaimable(rowProvider: string | null | undefined, bridge: WhatsAppBridge): boolean {
  return String(rowProvider ?? '') === bridge;
}
