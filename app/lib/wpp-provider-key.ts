/**
 * The provider id wppconnect sends is not unique per message. On 2026-12-24 three different
 * messages in one chat all carried `false_24547034`, and two more shared `false_19756458`, so a
 * dedupe keyed on the raw id alone treats a new message as a redelivery and drops it silently.
 * The key has to name the message, not just the chat: raw id + chat id + message timestamp.
 * Bounded to 200 characters, the column's width. A payload with no timestamp falls back to the
 * raw id, which is the old behaviour - never worse.
 */
export function composeProviderMessageId(payload: Record<string, unknown>, rawId: string | null): string | null {
  if (!rawId) return null;
  const chat = typeof payload.chatId === 'string' ? payload.chatId : typeof payload.from === 'string' ? payload.from : '';
  const stamp = payload.timestamp ?? payload.t ?? '';
  return `${rawId}|${chat}|${stamp}`.slice(0, 200);
}
