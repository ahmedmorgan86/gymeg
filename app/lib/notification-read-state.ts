// Read state for the notification center. The panel used to keep the badge until the owner
// pressed "Mark all read" by hand: opening and reading cleared nothing, so the count looked
// stuck. These helpers own the arithmetic so the panel can mark what was actually seen.

export type NoticeView = { id: string; pulse: boolean; isMessage: boolean; memberId?: string };

export function parseRead(saved: string): string[] {
  try {
    const value: unknown = JSON.parse(saved);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(-500) : [];
  } catch {
    return [];
  }
}

export function unreadCount(notices: NoticeView[], read: string[]): number {
  const seen = new Set(read);
  return notices.reduce((n, notice) => (seen.has(notice.id) ? n : n + 1), 0);
}

/** Add ids to the read list: deduped, oldest dropped first, capped like the stored value. */
export function mergeRead(read: string[], ids: string[]): string[] {
  return [...new Set([...read, ...ids])].slice(-500);
}

/** The ids that were on screen while the panel was open; those are what "read" means on close. */
export function seenIds(notices: NoticeView[]): string[] {
  return notices.map((n) => n.id);
}
