// Handshake bookkeeping for the always-on WPPConnect worker.
//
// A connect request used to be tracked forever: if the WPPConnect server never
// reached CONNECTED, the worker kept re-checking the dead session every poll and
// reported it every time, which filled the audit log and never stopped. This
// registry keeps one connect attempt bounded:
//   - a state is reported only when it changes,
//   - a session that stays disconnected past a short grace ends as one FAILED,
//   - a handshake that never reaches CONNECTED ends as one FAILED (timeout),
//   - a throw during the check ends the attempt with one FAILED.
export const HANDSHAKE_TIMEOUT_MS = 3 * 60_000;
export const DISCONNECT_GRACE_MS = 20_000;

export function createHandshakes({ timeoutMs = HANDSHAKE_TIMEOUT_MS, graceMs = DISCONNECT_GRACE_MS } = {}) {
  const entries = new Map();

  function drop(sessionId) {
    return entries.delete(sessionId);
  }

  return {
    start(sessionId, { ownerId, branch }, nowMs) {
      entries.set(sessionId, { ownerId, branch, startedAt: nowMs, lastReported: null });
    },
    remove: drop,
    has(sessionId) {
      return entries.has(sessionId);
    },
    get(sessionId) {
      return entries.get(sessionId) ?? null;
    },
    ids() {
      return [...entries.keys()];
    },
    size() {
      return entries.size;
    },
    /**
     * Decide what to report for an observed status of a tracked handshake.
     * Returns {report, status, error?, drop}.
     */
    observe(sessionId, mapped, nowMs) {
      const entry = entries.get(sessionId);
      if (!entry) return { report: false, status: mapped, drop: false };
      const elapsed = nowMs - entry.startedAt;

      if (mapped === 'CONNECTED') {
        drop(sessionId);
        return { report: true, status: 'CONNECTED', drop: true };
      }

      if (elapsed >= timeoutMs) {
        drop(sessionId);
        return { report: true, status: 'FAILED', error: 'handshake_timeout', drop: true };
      }

      if (mapped === 'DISCONNECTED' && elapsed >= graceMs) {
        drop(sessionId);
        return { report: true, status: 'FAILED', error: 'session_disconnected', drop: true };
      }

      const changed = entry.lastReported !== mapped;
      entry.lastReported = mapped;
      return { report: changed, status: mapped, drop: false };
    },
    /** End a tracked handshake after an error; report FAILED once. */
    fail(sessionId, error) {
      if (!entries.has(sessionId)) return { report: false, status: 'FAILED', drop: false };
      drop(sessionId);
      return { report: true, status: 'FAILED', error, drop: true };
    },
  };
}
