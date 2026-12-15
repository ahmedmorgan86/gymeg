/**
 * Session status resolution for the always-on worker.
 *
 * The worker asks the WPPConnect server two questions: /status-session and
 * /check-connection-session. Either call can fail for reasons that say nothing
 * about the phone: a restarting container, an expired session token, a timeout.
 * Reading one failed call as DISCONNECTED is what showed the owner "not
 * connected" for a number that was still linked, and his next move - pressing
 * "connect" - restarts the session and asks for a QR again.
 *
 * So a failed probe is only believed after PROBE_FAILURE_THRESHOLD consecutive
 * failures. Until then the worker keeps the last state it knew and reports
 * nothing, which leaves the stored row exactly as it was.
 */

export const PROBE_FAILURE_THRESHOLD = 2;

export function mapWppStatus(raw) {
  const s = String(raw || '').toUpperCase();
  if (s === 'CONNECTED' || s === 'ISLOGGED' || s === 'INCHAT') return 'CONNECTED';
  if (s === 'QRCODE' || s === 'PHONECODE' || s === 'WAITING_FOR_QR') return 'WAITING_FOR_QR';
  if (s === 'INITIALIZING' || s === 'STARTING') return 'STARTING';
  if (s === 'PAIRING' || s === 'CONNECTING') return 'CONNECTING';
  if (s === 'RECONNECTING') return 'RECONNECTING';
  if (s === 'CLOSED' || s === 'DISCONNECTED' || s === 'UNPAIRED') return 'DISCONNECTED';
  return 'FAILED';
}

/**
 * Turn the two probes into one answer.
 * statusOk / rawStatus come from /status-session; connectionProbe is
 * { ok, linked } from /check-connection-session, or null when it was not asked.
 * A conclusive answer is one the server actually gave.
 */
export function resolveSessionProbe({ statusOk, rawStatus, connectionProbe }) {
  if (statusOk) {
    let status = mapWppStatus(rawStatus);
    if (status !== 'CONNECTED' && connectionProbe?.ok && connectionProbe.linked) status = 'CONNECTED';
    return { status, conclusive: true };
  }
  if (connectionProbe?.ok) {
    return { status: connectionProbe.linked ? 'CONNECTED' : 'DISCONNECTED', conclusive: true };
  }
  return { status: null, conclusive: false };
}

export function createSessionStatusTracker({ failureThreshold = PROBE_FAILURE_THRESHOLD } = {}) {
  const sessions = new Map();

  return {
    /**
     * Returns { report, status }. report=false means "not enough evidence, leave
     * the stored row alone and look again on the next poll".
     */
    observe(sessionId, probe) {
      const current = sessions.get(sessionId) ?? { status: null, failures: 0 };
      const resolved = resolveSessionProbe(probe);

      if (resolved.conclusive) {
        sessions.set(sessionId, { status: resolved.status, failures: 0 });
        return { report: true, status: resolved.status };
      }

      const failures = current.failures + 1;
      if (failures < failureThreshold) {
        sessions.set(sessionId, { status: current.status, failures });
        return { report: false, status: current.status ?? 'DISCONNECTED' };
      }

      sessions.set(sessionId, { status: 'DISCONNECTED', failures: 0 });
      return { report: true, status: 'DISCONNECTED' };
    },
    get(sessionId) {
      return sessions.get(sessionId) ?? null;
    },
    remove(sessionId) {
      sessions.delete(sessionId);
    },
  };
}

/**
 * A restore attempt is a real browser start, so it is rate limited per session.
 * It exists for one case: a session the worker had just seen connected, which
 * the server then lost. That is the server dropping its runtime, not the phone
 * unlinking, and the stored profile comes back without a QR.
 */
export function createRestoreGuard({ minIntervalMs = 10 * 60_000 } = {}) {
  const lastAttempt = new Map();
  return {
    claim(sessionId, nowMs = Date.now()) {
      const last = lastAttempt.get(sessionId) ?? 0;
      if (nowMs - last < minIntervalMs) return false;
      lastAttempt.set(sessionId, nowMs);
      return true;
    },
    forget(sessionId) {
      lastAttempt.delete(sessionId);
    },
  };
}

/** How long after a held pull to go back for the next one. Short: the hold was the wait. */
export const AFTER_HOLD_DELAY_MS = 250;

/**
 * How long to wait before the next poll. A pairing in flight is the one moment
 * the owner is watching the screen, so the worker checks the server far more
 * often while a handshake is open and goes back to its normal cadence after.
 *
 * A pull that the server held open (long-poll, `GYMEG_WORKER_LONGPOLL_MS`) is itself
 * the wait: it returns the moment work appears. Sleeping a whole interval after it
 * leaves a window with nothing listening, which is how a queued reply still waited
 * 15 seconds with the long-poll switched on.
 */
export function nextPollDelay({ activeHandshakes, pollMs, fastPollMs, heldPull = false }) {
  if (activeHandshakes > 0) return Math.min(fastPollMs, pollMs);
  if (heldPull) return Math.min(AFTER_HOLD_DELAY_MS, pollMs);
  return pollMs;
}
