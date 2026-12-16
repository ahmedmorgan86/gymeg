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
  const id = typeof payload.id === 'string' ? payload.id : typeof payload.messageId === 'string' ? payload.messageId : null;
  return id && id.trim() ? id : null;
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
