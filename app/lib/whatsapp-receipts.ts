/**
 * Delivery receipts for automated WhatsApp sends.
 *
 * The outbox row's own status says what the provider accepted; these two columns say what
 * the phone did afterwards. The provider sends the same receipt twice, and out of order,
 * so the update only ever moves forward: an older 'sent' ack must not overwrite a
 * 'delivered' or 'read' one. That ordering lives in one place, here, so the webhook and
 * the test cannot drift apart.
 */
export const RECEIPT_ORDER = ['sent', 'delivered', 'read'] as const;
export type DeliveryReceipt = (typeof RECEIPT_ORDER)[number];

/** WPP sends a numeric ack: 1 sent, 2 delivered, 3 read. */
export function receiptFromAck(ack: unknown): DeliveryReceipt | null {
  const map: Record<number, DeliveryReceipt> = { 1: 'sent', 2: 'delivered', 3: 'read' };
  return map[Number(ack)] ?? null;
}

/** The message id on an ack payload, from either name a WPPConnect build uses. */
export function ackMessageId(payload: Record<string, unknown>): string | null {
  for (const candidate of [payload.id, payload.messageId]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
    // A WPPConnect ack carries the message model, not a flat id: its `id` is a message-key
    // object ({fromMe, remote, id, _serialized}) rather than a string. Reading the
    // serialized form is what makes a receipt land at all; the plain string stays first so
    // a build that sends one still works.
    if (candidate && typeof candidate === 'object') {
      const key = candidate as Record<string, unknown>;
      for (const name of ['_serialized', 'id', 'serialized']) {
        const value = key[name];
        if (typeof value === 'string' && value.trim()) return value;
      }
    }
  }
  return null;
}

/** The same decision in SQL, for the outbox row that matches the provider message id. */
export function outboxReceiptSql() {
  const rank = (value: string) => `COALESCE(array_position(ARRAY['sent','delivered','read'], ${value}), 0)`;
  return `UPDATE gymos.whatsapp_outbox
             SET delivery_status = $3,
                 delivery_updated_at = now()
           WHERE owner_id = $1
             AND provider_id = $2
             AND ${rank('$3')} > ${rank('delivery_status')}`;
}
