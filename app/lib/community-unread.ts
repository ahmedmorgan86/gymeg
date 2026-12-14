/** Unread member messages in the club's conversations.
 *
 *  The sidebar badge, the "Unread" tab and each conversation's "n new" pill all read
 *  this one rule, so the number next to the section and the list it opens cannot
 *  disagree. A message is unread when the member wrote it, the staff member has opened
 *  that conversation at least once (the first visit seeds the marks, so a club's history
 *  does not light up on the day the feature arrives), it is newer than that moment, and
 *  it has not been marked read. The club's own reply is never unread, so answering a
 *  member never raises a badge.
 */
export type ConversationMessage = { id: string; member: string; branch: string; side: 'staff' | 'member'; at: string };

export type UnreadScope = {
  branch: string;
  memberIds: ReadonlySet<string>;
  /** When this staff member last opened each conversation, as message stamps. */
  seen: Readonly<Record<string, string>>;
  /** The shared read list: `msg:<id>` entries, the same ids the notification bell uses. */
  readIds: readonly string[];
  /** Narrow to one conversation. */
  member?: string;
};

/** The unread member messages, in thread order. */
export function unreadMessageIds(messages: readonly ConversationMessage[], scope: UnreadScope): string[] {
  const read = new Set(scope.readIds);
  const unread: string[] = [];
  for (const message of messages) {
    if (message.side !== 'member') continue;
    if (message.branch !== scope.branch) continue;
    if (scope.member && message.member !== scope.member) continue;
    if (!scope.memberIds.has(message.member)) continue;
    if (read.has('msg:' + message.id)) continue;
    const openedAt = scope.seen[message.member];
    if (!openedAt || !(message.at > openedAt)) continue;
    unread.push(message.id);
  }
  return unread;
}

/** The unread count for one conversation. */
export function threadUnreadCount(messages: readonly ConversationMessage[], scope: UnreadScope, member: string): number {
  return unreadMessageIds(messages, { ...scope, member }).length;
}

/** The conversations with something unread, newest message first seen first. */
export function unreadThreads(messages: readonly ConversationMessage[], scope: UnreadScope): string[] {
  const threads: string[] = [];
  const unread = new Set(unreadMessageIds(messages, scope));
  if (!unread.size) return threads;
  for (const message of messages) {
    if (!unread.has(message.id)) continue;
    if (!threads.includes(message.member)) threads.push(message.member);
  }
  return threads;
}

/** The badge: the number of conversations the Unread tab lists. */
export function unreadThreadCount(messages: readonly ConversationMessage[], scope: UnreadScope): number {
  return unreadThreads(messages, scope).length;
}
