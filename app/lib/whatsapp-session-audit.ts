/**
 * Session-report bookkeeping for the always-on WPPConnect worker.
 *
 * The worker re-checks a linked session every few seconds. Recording an audit
 * row for a state that did not change buried the audit log: one disconnected
 * session produced about 17,000 rows a day. The report endpoint now writes an
 * audit row only when this function says the stored connection actually moved.
 */
export type SessionSnapshot = {
  status?: string | null;
  last_error?: string | null;
  connected_phone?: string | null;
  qr_data_url?: string | null;
};

export function sessionStateChanged(
  previous: SessionSnapshot | null | undefined,
  next: SessionSnapshot | null | undefined,
): boolean {
  if (!next) return false;
  if (!previous) return true;
  if ((previous.status ?? '') !== (next.status ?? '')) return true;
  if ((previous.last_error ?? '') !== (next.last_error ?? '')) return true;
  if ((previous.connected_phone ?? '') !== (next.connected_phone ?? '')) return true;
  // A QR that keeps refreshing is the same state; only its presence is a change.
  return Boolean(previous.qr_data_url) !== Boolean(next.qr_data_url);
}
