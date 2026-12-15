import http from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createHandshakes } from './handshake.mjs';
import {
  createRestoreGuard,
  createSessionStatusTracker,
  mapWppStatus,
  nextPollDelay,
  resolveSessionProbe,
} from './session-status.mjs';

const GYMEG_BASE = (process.env.GYMEG_API_BASE_URL || '').replace(/\/+$/, '');
const WORKER_SECRET = process.env.GYMEG_WPP_WORKER_SECRET || '';
const WPP_URL = (process.env.WPP_SERVER_URL || 'http://wppconnect:21465').replace(/\/+$/, '');
const WPP_SECRET = process.env.WPP_SECRET_KEY || '';
const POLL_MS = Math.max(5000, Number(process.env.WORKER_POLL_INTERVAL_MS || 15000));
// While a pairing is open the owner is watching the screen, so ask the server
// more often than the normal cadence.
const FAST_POLL_MS = Math.max(1000, Number(process.env.WORKER_FAST_POLL_INTERVAL_MS || 1500));
const WEBHOOK_PORT = Number(process.env.WEBHOOK_PORT || 3100);
const WEBHOOK_CALLBACK_URL = process.env.WEBHOOK_CALLBACK_URL || `http://gymeg-worker:${WEBHOOK_PORT}/wpp-webhook`;

if (!GYMEG_BASE || !WORKER_SECRET || !WPP_SECRET) {
  console.error('[worker] Missing GYMEG_API_BASE_URL, GYMEG_WPP_WORKER_SECRET, or WPP_SECRET_KEY');
  process.exit(1);
}

const sessionTokens = new Map();
const handshakes = createHandshakes();
const statusTracker = createSessionStatusTracker();
const restoreGuard = createRestoreGuard();
const RESTORE_SETTLE_MS = Number(process.env.WORKER_RESTORE_SETTLE_MS || 4000);

function signRequest(bodyStr) {
  const ts = String(Date.now());
  const sig = createHmac('sha256', WORKER_SECRET).update(`${ts}.${bodyStr}`).digest('hex');
  return { ts, sig };
}

async function gymegFetch(path, method = 'GET', bodyObj = null) {
  const bodyStr = bodyObj ? JSON.stringify(bodyObj) : '';
  const { ts, sig } = signRequest(bodyStr);
  const res = await fetch(`${GYMEG_BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-GymEG-Worker-Timestamp': ts,
      'X-GymEG-Worker-Signature': sig,
    },
    ...(bodyObj ? { body: bodyStr } : {}),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`GYMEG ${path} HTTP ${res.status}`);
  return res.json();
}

async function getSessionToken(sessionId) {
  if (sessionTokens.has(sessionId)) return sessionTokens.get(sessionId);
  const res = await fetch(`${WPP_URL}/api/${encodeURIComponent(sessionId)}/${encodeURIComponent(WPP_SECRET)}/generate-token`, {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`WPP generate-token HTTP ${res.status}`);
  const data = await res.json();
  if (!data?.token) throw new Error('WPP token missing');
  sessionTokens.set(sessionId, data.token);
  return data.token;
}

async function wppCall(sessionId, path, method = 'GET', body = undefined) {
  const token = await getSessionToken(sessionId);
  const res = await fetch(`${WPP_URL}/api/${encodeURIComponent(sessionId)}${path}`, {
    method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 401) {
    sessionTokens.delete(sessionId);
  }
  const text = await res.text();
  try {
    return { ok: res.ok, status: res.status, data: JSON.parse(text) };
  } catch {
    return { ok: res.ok, status: res.status, data: { raw: text } };
  }
}

async function handleSessionCommand(cmd) {
  const { ownerId, branch, sessionId, action, pairingPhone } = cmd;
  try {
    if (action === 'disconnect') {
      handshakes.remove(sessionId);
      statusTracker.remove(sessionId);
      restoreGuard.forget(sessionId);
      await wppCall(sessionId, '/logout-session', 'POST', {}).catch(() => {});
      await wppCall(sessionId, '/close-session', 'POST', {}).catch(() => {});
      await gymegFetch('/api/whatsapp/worker/report', 'POST', {
        kind: 'session',
        ownerId,
        branch,
        sessionId,
        status: 'DISCONNECTED',
      });
      return;
    }

    if (action === 'connect' || action === 'status' || action === 'none') {
      if (action === 'connect') {
        handshakes.start(sessionId, { ownerId, branch }, Date.now());
        // Only start a new pairing when the WPPConnect server has no live session.
        // Restarting it blindly is what made the app ask for a QR again while the
        // phone still showed the number as a linked device.
        const live = await wppCall(sessionId, '/check-connection-session', 'GET').catch(() => null);
        if (!(live?.ok && live.data?.status === true)) {
          // Linking by phone number: the server keeps a session that is already showing
          // a QR and ignores a second start, so close it first. The number goes in the
          // start body; the server then reports the 8-character code through the
          // 'phoneCode' webhook event. Digits only, country code first.
          const phone = typeof pairingPhone === 'string' && /^[1-9]\d{9,14}$/.test(pairingPhone) ? pairingPhone : null;
          if (phone) await wppCall(sessionId, '/close-session', 'POST', {}).catch(() => {});
          await wppCall(sessionId, '/start-session', 'POST', {
            webhook: WEBHOOK_CALLBACK_URL,
            waitQrCode: false,
            ...(phone ? { phone } : {}),
          });
        }
      }
      const st = await wppCall(sessionId, '/status-session', 'GET');
      let qrDataUrl = st.ok ? st.data?.qrcode || null : null;
      let phone = null;

      // Either probe can fail without the phone being gone, so ask the second one
      // before drawing a conclusion.
      let connectionProbe = null;
      if (!st.ok || mapWppStatus(st.data?.status) !== 'CONNECTED') {
        const connCheck = await wppCall(sessionId, '/check-connection-session', 'GET').catch(() => null);
        if (connCheck) connectionProbe = { ok: connCheck.ok, linked: connCheck.data?.status === true };
      }

      const before = statusTracker.get(sessionId);
      const probe = statusTracker.observe(sessionId, {
        statusOk: st.ok,
        rawStatus: st.data?.status,
        connectionProbe,
      });
      // Not enough evidence yet: leave the stored row alone and look again on the
      // next poll, instead of showing the owner a false "not connected".
      if (!probe.report) return;

      let mapped = probe.status;

      // A session the worker just saw connected and the server has now lost is
      // the server dropping its runtime, not the phone unlinking. Ask it to
      // restore the stored profile once before the owner is sent to pair again:
      // a profile that is still linked comes back CONNECTED with no QR.
      if (mapped === 'DISCONNECTED' && before?.status === 'CONNECTED' && restoreGuard.claim(sessionId)) {
        const restarted = await wppCall(sessionId, '/start-session', 'POST', {
          webhook: WEBHOOK_CALLBACK_URL,
          waitQrCode: false,
        }).catch(() => null);
        if (restarted?.ok) {
          await new Promise((resolve) => setTimeout(resolve, RESTORE_SETTLE_MS));
          const settled = await wppCall(sessionId, '/status-session', 'GET');
          const settledConn = await wppCall(sessionId, '/check-connection-session', 'GET').catch(() => null);
          const settledProbe = {
            statusOk: settled.ok,
            rawStatus: settled.data?.status,
            connectionProbe: settledConn
              ? { ok: settledConn.ok, linked: settledConn.data?.status === true }
              : null,
          };
          const restored = resolveSessionProbe(settledProbe);
          if (restored.conclusive && restored.status !== 'DISCONNECTED') {
            statusTracker.observe(sessionId, settledProbe);
            mapped = restored.status;
            if (mapped === 'WAITING_FOR_QR') qrDataUrl = settled.data?.qrcode || qrDataUrl;
          }
        }
      }
      if (mapped === 'CONNECTED') {
        handshakes.remove(sessionId);
        qrDataUrl = null;
        const host = await wppCall(sessionId, '/host-device', 'GET').catch(() => null);
        const rawPhone = host?.data?.response?.phoneNumber || host?.data?.response?.id?.user || host?.data?.response?.wid?.user || null;
        phone = rawPhone ? String(rawPhone).replace(/@c\.us$/i, '') : null;
      } else if (mapped === 'WAITING_FOR_QR' || qrDataUrl) {
        mapped = 'WAITING_FOR_QR';
        if (!qrDataUrl) {
          const qrRes = await wppCall(sessionId, '/qrcode-session', 'GET');
          qrDataUrl = qrRes.data?.qrcode || null;
        }
      }

      // A tracked connect attempt reports only real state changes and ends with a
      // single terminal status, so a dead session cannot keep writing audit rows.
      let reportedStatus = mapped;
      let reportedError;
      if (handshakes.has(sessionId)) {
        const decision = handshakes.observe(sessionId, mapped, Date.now());
        if (!decision.report) return;
        reportedStatus = decision.status;
        reportedError = decision.error;
        if (decision.status !== 'CONNECTED' && decision.status !== 'WAITING_FOR_QR') qrDataUrl = null;
      }

      await gymegFetch('/api/whatsapp/worker/report', 'POST', {
        kind: 'session',
        ownerId,
        branch,
        sessionId,
        status: reportedStatus,
        qrDataUrl,
        connectedPhone: reportedStatus === 'CONNECTED' ? phone : null,
        ...(reportedError ? { error: reportedError } : {}),
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 120) : 'worker_error';
    const decision = handshakes.has(sessionId) ? handshakes.fail(sessionId, message) : { report: true };
    if (!decision.report) return;
    await gymegFetch('/api/whatsapp/worker/report', 'POST', {
      kind: 'session',
      ownerId,
      branch,
      sessionId,
      status: 'FAILED',
      error: message,
    }).catch(() => {});
  }
}

async function handleOutboxJob(job) {
  try {
    const res = await wppCall(job.sessionId, '/send-message', 'POST', {
      phone: job.to,
      message: job.text,
      isGroup: false,
    });
    const providerMessageId = res.data?.response?.[0]?.id || res.data?.id || null;
    await gymegFetch('/api/whatsapp/worker/report', 'POST', {
      kind: 'outbox',
      ownerId: job.ownerId,
      jobId: job.id,
      status: res.ok ? 'sent' : 'failed',
      providerMessageId,
      errorCode: res.ok ? null : `wpp_${res.status}`,
    });
  } catch {
    // Ambiguous network error: mark unknown so we never double-send automatically
    await gymegFetch('/api/whatsapp/worker/report', 'POST', {
      kind: 'outbox',
      ownerId: job.ownerId,
      jobId: job.id,
      status: 'unknown',
      errorCode: 'delivery_unconfirmed_do_not_retry',
    }).catch(() => {});
  }
}

let polling = false;
// How long a pull took. A pull the app held open means the long-poll is on, and the next one
// should follow at once instead of after a full interval.
const HELD_PULL_MIN_MS = 2000;
let lastPullHeld = false;

async function pollOnce() {
  if (polling) return;
  polling = true;
  try {
    const pullStartedAt = Date.now();
    const work = await gymegFetch('/api/whatsapp/worker/pull', 'GET');
    lastPullHeld = Date.now() - pullStartedAt >= HELD_PULL_MIN_MS;
    const seen = new Set();
    for (const cmd of work.sessionCommands || []) {
      seen.add(cmd.sessionId);
      await handleSessionCommand(cmd);
    }
    for (const sid of handshakes.ids()) {
      if (seen.has(sid)) continue;
      const info = handshakes.get(sid);
      if (!info) continue;
      await handleSessionCommand({ ownerId: info.ownerId, branch: info.branch, sessionId: sid, action: 'status' });
    }
    for (const job of work.outboxJobs || []) {
      await handleOutboxJob(job);
    }
  } catch (err) {
    console.error('[worker] poll error:', err instanceof Error ? err.message : err);
  } finally {
    polling = false;
  }
}

// HMAC check for inbound wake calls, mirroring the app's worker-request signing.
function verifyWakeRequest(req, rawBody) {
  if (!WORKER_SECRET) return false;
  const ts = req.headers['x-gymeg-worker-timestamp'] || '';
  const sig = req.headers['x-gymeg-worker-signature'] || '';
  const t = Number(ts);
  if (!ts || !sig || !Number.isFinite(t) || Math.abs(Date.now() - t) > 5 * 60_000) return false;
  const expected = createHmac('sha256', WORKER_SECRET).update(`${ts}.${rawBody}`).digest('hex');
  const a = Buffer.from(String(sig));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (req.method === 'POST' && req.url === '/wpp-webhook') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    try {
      const payload = JSON.parse(raw);
      await gymegFetch('/api/whatsapp/wpp-webhook', 'POST', payload);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    } catch {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
    }
    return;
  }
  // The app posts here when it just queued work for us (outbox row, session
  // command). Pull immediately instead of waiting out the current poll tick.
  if (req.method === 'POST' && req.url === '/wake') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    if (!verifyWakeRequest(req, raw)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
      return;
    }
    res.writeHead(202, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    void pollOnce();
    return;
  }
  res.writeHead(404);
  res.end();
});

function scheduleNextPoll() {
  const delay = nextPollDelay({
    activeHandshakes: handshakes.size(),
    pollMs: POLL_MS,
    fastPollMs: FAST_POLL_MS,
    heldPull: lastPullHeld,
  });
  setTimeout(() => {
    void pollOnce().then(scheduleNextPoll, scheduleNextPoll);
  }, delay);
}

server.listen(WEBHOOK_PORT, '0.0.0.0', () => {
  console.log(
    `[worker] listening on :${WEBHOOK_PORT}, polling every ${POLL_MS}ms (${FAST_POLL_MS}ms while pairing)`
  );
  void pollOnce().then(scheduleNextPoll, scheduleNextPoll);
});
