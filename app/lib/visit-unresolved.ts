/**
 * A kept visit that is still not recorded a day after the scan.
 *
 * The day is measured from `packet.serverNow`, never from the device clock: a tablet whose clock
 * is hours out would otherwise raise the alert early, or never. With no server-stamped packet
 * there is no alert at all, and the item stays visible in the "not recorded yet" count instead.
 *
 * One notice per item: the request id is derived from the item, so a retry is the same request and
 * the server's receipt makes it one club event and one owner alert.
 */
export const UNRESOLVED_AFTER_MS = 24 * 3600 * 1000;

export type UnresolvedSource = {
  id: string;
  at?: string;
  error?: string;
  paused?: boolean;
  operation?: { branch?: unknown; member?: unknown; code?: unknown; at?: unknown };
};

export type UnresolvedNotice = {
  /** The queue item this notice is about. */
  id: string;
  /** Deterministic per item, and distinct from the visit replay's own request id. */
  requestId: string;
  member: string;
  code: string;
  branch: string;
  at: string;
  /** The club event's detail: the reason code and the scan time, and the card when there is one. */
  detail: string;
};

export function unresolvedDue(
  items: readonly UnresolvedSource[],
  serverNow: number | undefined | null,
  already: Iterable<string> = [],
): UnresolvedNotice[] {
  if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) return [];
  const seen = new Set(already);
  const due: UnresolvedNotice[] = [];
  for (const item of items) {
    if (!item || seen.has(item.id)) continue;
    const operation = item.operation ?? {};
    const fromItem = typeof item.at === 'string' ? item.at : '';
    const fromOperation = typeof operation.at === 'string' ? operation.at : '';
    const at = fromItem || fromOperation;
    const scan = Date.parse(at);
    if (!Number.isFinite(scan)) continue;
    if (serverNow - scan < UNRESOLVED_AFTER_MS) continue;
    const branch = typeof operation.branch === 'string' ? operation.branch : '';
    const member = typeof operation.member === 'string' ? operation.member : '';
    const code = typeof operation.code === 'string' ? operation.code : '';
    if (!branch || (!member && !code)) continue;
    const reason = typeof item.error === 'string' && item.error ? item.error : item.paused ? 'review' : 'waiting';
    due.push({
      id: item.id,
      requestId: item.id + '-unresolved',
      member,
      code,
      branch,
      at,
      detail: `${reason}; scan ${at}${code ? '; card ' + code : ''}`,
    });
  }
  return due;
}
