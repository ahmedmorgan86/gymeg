import { createHmac, timingSafeEqual } from 'node:crypto';
import {displayDate} from './display-date.ts';
import { z } from 'zod';

export const WPP_SESSION_STATES = [
  'DISCONNECTED',
  'STARTING',
  'WAITING_FOR_QR',
  'QR_EXPIRED',
  'CONNECTING',
  'CONNECTED',
  'RECONNECTING',
  'FAILED',
] as const;

export type WppSessionStatus = (typeof WPP_SESSION_STATES)[number];
export type WhatsAppProviderKind = 'meta' | 'wppconnect' | 'manual';

export const autoReplyRuleSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  enabled: z.boolean(),
  name: z.string().trim().min(1).max(100),
  keywords: z.array(z.string().trim().min(1).max(80)).max(30),
  replyText: z.string().trim().min(1).max(2000),
  welcomeText: z.string().trim().max(2000).default(''),
  offHoursText: z.string().trim().max(2000).default(''),
  activeDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  startHour: z.number().int().min(0).max(23).default(8),
  endHour: z.number().int().min(0).max(23).default(23),
  handoffToStaff: z.boolean().default(false),
  cooldownMinutes: z.number().int().min(1).max(1440).default(30),
});

export type AutoReplyRule = z.infer<typeof autoReplyRuleSchema>;

function sessionSalt(): string {
  return process.env.GYMEG_WPP_WORKER_SECRET || process.env.SESSION_SECRET || process.env.AUTH_SECRET || 'gymeg-wpp-session-salt';
}

/**
 * Derives a non-predictable, collision-resistant WPPConnect session ID from tenant + branch.
 */
export function deriveWppSessionId(ownerId: string, branchId: string): string {
  const digest = createHmac('sha256', sessionSalt())
    .update(`${ownerId}|${branchId}`)
    .digest('hex')
    .slice(0, 24);
  return `gym_${digest}`;
}

/**
 * Best-effort push to the Always-On worker so it pulls immediately instead of
 * waiting for its next poll tick. No-op unless GYMEG_WORKER_WAKE_URL points at
 * the worker's public /wake endpoint. Fire-and-forget: a missed wake only means
 * the work is picked up on the next regular poll.
 */
/**
 * Where the worker's `/wake` endpoint lives, when a deployment can reach it at all.
 *
 * There is deliberately no derived default: the app that serves the site and the worker do not
 * always share a host (`deploy/standby-vm.md`), so a guessed address would either point at nothing
 * or force the worker's port open. The sub-second path is the pull long-poll instead
 * (`GYMEG_WORKER_LONGPOLL_MS`), which needs no address. This returns null when nothing is
 * configured, and the caller says so once rather than going quiet.
 */
export function resolveWorkerWakeUrl(env: Record<string, string | undefined> = process.env): string | null {
  const explicit = env.GYMEG_WORKER_WAKE_URL?.trim();
  if (!explicit) return null;
  try {
    const url = new URL(explicit);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * One warning per process. A wake that cannot be sent is a reply that waits for the next poll,
 * and the reason this exists is that it went quiet once without anyone noticing.
 */
let wakeWarningLogged = false;
function warnWakeOnce(message: string): void {
  if (wakeWarningLogged) return;
  wakeWarningLogged = true;
  console.warn(`[whatsapp-wake] ${message}`);
}

/** Test seam: forget that a warning was already logged. */
export function __resetWakeWarning(): void {
  wakeWarningLogged = false;
}

export function wakeWppWorker(reason: string): void {
  const secret = process.env.GYMEG_WPP_WORKER_SECRET;
  const url = resolveWorkerWakeUrl();
  if (!url) {
    warnWakeOnce('no wake URL: set GYMEG_WORKER_WAKE_URL to a private /wake address, or set GYMEG_WORKER_LONGPOLL_MS so the pull is held open. Replies will wait for the next poll.');
    return;
  }
  if (!secret) {
    warnWakeOnce('GYMEG_WPP_WORKER_SECRET is missing, so the wake cannot be signed. Replies will wait for the next poll.');
    return;
  }
  const ts = String(Date.now());
  const body = JSON.stringify({ reason });
  const signature = signWorkerPayload(ts, body, secret);
  void fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-gymeg-worker-timestamp': ts,
      'x-gymeg-worker-signature': signature,
    },
    body,
    signal: AbortSignal.timeout(4000),
  })
    .then((response) => {
      // A 404 is the failure this change exists for: the URL resolved, nothing accepted it, and
      // the reply silently waited out the poll.
      if (!response.ok) warnWakeOnce(`${url} answered ${response.status}; the reply waits for the next poll.`);
    })
    .catch((error: unknown) => {
      warnWakeOnce(`${url} was not reachable (${error instanceof Error ? error.message : String(error)}); the reply waits for the next poll.`);
    });
}

export function signWorkerPayload(timestampMs: string, rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(`${timestampMs}.${rawBody}`).digest('hex');
}

/**
 * Verifies HMAC-SHA256 signature and 5-minute replay window for Always-On Worker requests.
 */
export function verifyWorkerRequest(request: Request, rawBody: string, nowMs = Date.now()): boolean {
  const secret = process.env.GYMEG_WPP_WORKER_SECRET;
  if (!secret) return false;
  const ts = request.headers.get('x-gymeg-worker-timestamp') ?? '';
  const sig = request.headers.get('x-gymeg-worker-signature') ?? '';
  if (!/^\d{10,16}$/.test(ts) || !/^[a-f0-9]{64}$/i.test(sig)) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(nowMs - tsNum) > 5 * 60 * 1000) return false;

  const expected = signWorkerPayload(ts, rawBody, secret);
  const a = Buffer.from(sig.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export type TemplateVars = {
  name?: string;
  gym?: string;
  branch?: string;
  expires?: string;
  /** The end of the term the member is in today; `expires` is the last term they have booked. */
  currentEnd?: string;
  balance?: string;
  date?: string;
  occasion?: string;
};

/**
 * Renders WhatsApp text templates supporting all GYMEG placeholders cleanly.
 */
export function renderWhatsAppText(template: string, vars: TemplateVars): string {
  return template
    .replaceAll('{name}', vars.name ?? '')
    .replaceAll('{gym}', vars.gym ?? '')
    .replaceAll('{branch}', vars.branch ?? '')
    .replaceAll('{expires}', displayDate(vars.expires ?? ''))
    .replaceAll('{balance}', vars.balance ?? '')
    .replaceAll('{date}', vars.date ?? '')
    .replaceAll('{occasion}', vars.occasion ?? '');
}

export type AutoReplySkipReason = 'cooldown' | 'off_hours' | 'no_keyword';
export type AutoReplySkip = { ruleId: string; reason: AutoReplySkipReason };
export type AutoReplyMatch = { matchedRuleId: string; replyText: string; handoff: boolean };

export type AutoReplyParams = {
  rules: Array<{
    id: string;
    enabled: boolean;
    keywords: string[];
    reply_text: string;
    welcome_text?: string;
    off_hours_text?: string;
    active_days?: number[];
    start_hour?: number;
    end_hour?: number;
    handoff_to_staff?: boolean;
    cooldown_minutes?: number;
  }>;
  inboundText: string;
  isFirstMessage: boolean;
  /** The thread's last reply. Only used when the caller has no per-rule timestamps. */
  lastAutoReplyAt?: string | null;
  /** When each rule last actually sent on this thread, keyed by rule id. */
  lastSentByRule?: Record<string, string | null | undefined>;
  nowIso: string;
  timeZone: string;
  vars: TemplateVars;
};

/**
 * Deterministic rule-based auto-reply evaluator (no paid AI required) with cooldown & working-hours guard.
 *
 * The cooldown is per rule and per thread, not per thread alone: one sales answer must not silence a
 * support question or a booking request that lands on the same thread a minute later. A caller that
 * knows when each rule last sent passes `lastSentByRule`; `lastAutoReplyAt` stays as the fallback for
 * a caller that only knows one timestamp.
 *
 * Every rule that did not answer comes back in `skips` with its reason, so the caller can record a
 * message no rule answered instead of swallowing it.
 */
export function evaluateAutoReplyWithTrace(params: AutoReplyParams): { match: AutoReplyMatch | null; skips: AutoReplySkip[] } {
  const { rules, inboundText, isFirstMessage, lastAutoReplyAt, lastSentByRule, nowIso, timeZone, vars } = params;
  const skips: AutoReplySkip[] = [];
  const text = inboundText.trim().toLowerCase();
  if (!text) return { match: null, skips };

  const nowMs = Date.parse(nowIso);
  const dt = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'Africa/Cairo',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(dt);
  const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const day = wdMap[parts.find((p) => p.type === 'weekday')?.value ?? 'Sun'] ?? 0;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  const lastSentFor = (ruleId: string): string | null =>
    lastSentByRule ? (lastSentByRule[ruleId] ?? null) : (lastAutoReplyAt ?? null);

  for (const r of rules) {
    if (!r.enabled) continue;
    const cooldownMs = Math.max(1, r.cooldown_minutes ?? 30) * 60 * 1000;
    const lastSent = lastSentFor(r.id);
    if (lastSent && nowMs - Date.parse(lastSent) < cooldownMs) {
      skips.push({ ruleId: r.id, reason: 'cooldown' });
      continue;
    }

    const activeDays = Array.isArray(r.active_days) && r.active_days.length ? r.active_days : [0, 1, 2, 3, 4, 5, 6];
    const startH = r.start_hour ?? 0;
    const endH = r.end_hour ?? 23;
    const inHours = activeDays.includes(day) && (startH <= endH ? hour >= startH && hour <= endH : hour >= startH || hour <= endH);

    if (!inHours) {
      if (r.off_hours_text) {
        return {
          match: {
            matchedRuleId: r.id,
            replyText: renderWhatsAppText(r.off_hours_text, vars),
            handoff: Boolean(r.handoff_to_staff),
          },
          skips,
        };
      }
      skips.push({ ruleId: r.id, reason: 'off_hours' });
      continue;
    }

    const matchedKeyword = (r.keywords ?? []).some((kw) => kw.trim() && text.includes(kw.trim().toLowerCase()));
    if (matchedKeyword) {
      return {
        match: {
          matchedRuleId: r.id,
          replyText: renderWhatsAppText(r.reply_text, vars),
          handoff: Boolean(r.handoff_to_staff),
        },
        skips,
      };
    }

    if (isFirstMessage && r.welcome_text) {
      return {
        match: {
          matchedRuleId: r.id,
          replyText: renderWhatsAppText(r.welcome_text, vars),
          handoff: Boolean(r.handoff_to_staff),
        },
        skips,
      };
    }

    skips.push({ ruleId: r.id, reason: 'no_keyword' });
  }
  return { match: null, skips };
}

/** The reply a rule would send, or null. See `evaluateAutoReplyWithTrace` for the reasons behind a null. */
export function evaluateAutoReply(params: AutoReplyParams): AutoReplyMatch | null {
  return evaluateAutoReplyWithTrace(params).match;
}

/**
 * SSRF guard for any external webhook URL.
 */
export function isSafeWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return false;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

/** WhatsApp number for linking by code: digits only, country code first. Egyptian local 01xxxxxxxxx becomes 201xxxxxxxxx. Null when it cannot be a phone number. */
export function normalizePairingPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/[\s().+-]/g, '');
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('00')) d = d.slice(2);
  else if (/^01\d{9}$/.test(d)) d = '20' + d.slice(1);
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}
/** The 8-character code WhatsApp shows, as ABCD-EFGH; null for anything else. */
export function normalizePairingCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const c = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{8}$/.test(c) ? c.slice(0, 4) + '-' + c.slice(4) : null;
}
