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

export type NoticeFilter = 'all' | 'unread' | 'messages' | 'errors';
export type NoticeGroup<T extends NoticeView = NoticeView> = { key: 'notices' | 'messages'; count: number; rows: T[] };
export type PanelView<T extends NoticeView = NoticeView> = { groups: NoticeGroup<T>[]; total: number };

/**
 * One function decides everything the bell and the panel show. The badge is the sum of the
 * two group counts, each group count is the number of unread rows in that group, and the
 * rows are drawn from this same object - so the number and the list cannot disagree.
 * The filter narrows what is drawn, never what is counted: a filtered view still says how
 * many are unread in total.
 */
export function panelView<T extends NoticeView>(notices: T[], read: string[], filter: NoticeFilter = 'all'): PanelView<T> {
  const seen = new Set(read);
  const groups: NoticeGroup<T>[] = [
    { key: 'notices', count: 0, rows: [] },
    { key: 'messages', count: 0, rows: [] }
  ];
  for (const notice of notices) {
    const group = groups[notice.isMessage ? 1 : 0];
    if (!seen.has(notice.id)) group.count += 1;
    const shown =
      filter === 'all'
        ? true
        : filter === 'unread'
          ? !seen.has(notice.id)
          : filter === 'messages'
            ? notice.isMessage
            : !notice.isMessage && !notice.pulse;
    if (shown) group.rows.push(notice);
  }
  return { groups, total: groups[0].count + groups[1].count };
}

/** The badge number: the sum of the group counts the panel shows. */
export function unreadCount(notices: NoticeView[], read: string[]): number {
  return panelView(notices, read).total;
}

/** Add ids to the read list: deduped, oldest dropped first, capped like the stored value. */
export function mergeRead(read: string[], ids: string[]): string[] {
  return [...new Set([...read, ...ids])].slice(-500);
}

/** The ids that were on screen while the panel was open; those are what "read" means on close. */
export function seenIds(notices: NoticeView[]): string[] {
  return notices.map((n) => n.id);
}
