/** The WhatsApp inbox counter, per conversation.
 *
 *  The server zeroes the row when a conversation is opened, but the panel kept drawing
 *  the number it loaded until the whole panel was reloaded, so a conversation that had
 *  just been read still showed what was waiting in it. The clear belongs to the same
 *  action that opens it.
 */
export type InboxUnreadRow = { id: string; unread_count: number };

export function clearInboxUnread<T extends InboxUnreadRow>(rows: readonly T[], id: string): T[] {
  return rows.map((row) => (row.id === id && row.unread_count !== 0 ? { ...row, unread_count: 0 } : row));
}

export function inboxUnreadTotal(rows: readonly InboxUnreadRow[]): number {
  let total = 0;
  for (const row of rows) if (row.unread_count > 0) total += row.unread_count;
  return total;
}
