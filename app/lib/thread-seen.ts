/** When a staff member last opened a member conversation.
 *
 *  Kept on the device, scoped by club, staff member and branch, so opening a thread clears
 *  its notification without writing club state. That keeps the change additive: no schema
 *  change, nothing to migrate, and a rollback has nothing to clean up. A shared club device
 *  still keeps each staff member's marks apart because the key carries the staff id.
 */
export type ThreadSeen = Record<string, string>;

type SeenStore = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export const THREAD_SEEN_PREFIX = 'gymos.thread-seen.v1.';

export function threadSeenKey(owner: string, actor: string, branch: string): string {
  return THREAD_SEEN_PREFIX + owner + '|' + actor + '|' + branch;
}

export function parseThreadSeen(raw: string | null): ThreadSeen {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const out: ThreadSeen = {};
    for (const [member, at] of Object.entries(value as Record<string, unknown>))
      if (typeof at === 'string' && !Number.isNaN(Date.parse(at))) out[member] = at;
    return out;
  } catch {
    return {};
  }
}

export function readThreadSeen(store: SeenStore | null | undefined, key: string): ThreadSeen {
  if (!store) return {};
  try {
    return parseThreadSeen(store.getItem(key));
  } catch {
    return {};
  }
}

export function writeThreadSeen(store: SeenStore | null | undefined, key: string, seen: ThreadSeen): void {
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(seen));
  } catch {
    /* private mode or a full quota: unread simply keeps working in memory */
  }
}

/** Newest message per member thread, as `at` stamps. */
export function latestMessageAt(messages: readonly { member: string; at: string }[]): Record<string, string> {
  const latest: Record<string, string> = {};
  for (const message of messages)
    if (!latest[message.member] || message.at > latest[message.member]) latest[message.member] = message.at;
  return latest;
}

/** First time this build sees a thread, what is already in it counts as seen, so nothing
 *  lights up as unread on the day the feature arrives; only messages after that do. */
export function seedThreadSeen(seen: ThreadSeen, latest: Record<string, string>): { seen: ThreadSeen; changed: boolean } {
  const out = { ...seen };
  let changed = false;
  for (const [member, at] of Object.entries(latest))
    if (!(member in out)) {
      out[member] = at;
      changed = true;
    }
  return { seen: out, changed };
}

export function markThreadSeen(seen: ThreadSeen, member: string, at: string): ThreadSeen {
  if (seen[member] && seen[member] >= at) return seen;
  return { ...seen, [member]: at };
}

/** Incoming messages newer than the moment the staff member last opened the thread. */
export function unreadCount(
  messages: readonly { member: string; side: string; at: string }[],
  member: string,
  seenAt: string | undefined,
): number {
  if (!seenAt) return 0;
  let count = 0;
  for (const message of messages)
    if (message.member === member && message.side === 'member' && message.at > seenAt) count++;
  return count;
}
