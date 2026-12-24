import type {CronRunTrace} from './cron-heartbeat';

/**
 * The WhatsApp automation block published by /api/health, so a watchdog can see a
 * silent stop instead of inferring it from a healthy page.
 *
 * Shape is deliberately flat and small: the last heartbeat (when, which source,
 * its own sent counter), and the outbox the reminders actually leave through.
 * The heartbeat's `last_sent` counts only the Meta Cloud API, which no club uses,
 * so a good day still reads zero there; `outbox_last_sent_at` is the field that
 * answers "has anything actually gone out". No owner id, phone number or message
 * body is in here, and the route is public, so nothing club-specific may be added.
 */
export type WhatsappOutboxSummary = {
  pending_due: number;
  oldest_pending_minutes: number | null;
  last_sent_at: string | null;
  sent_24h: number;
};

export type WhatsappPullProbe = {
  last_pull_at: string | null;
  pull_count_1h: number;
  pull_age_seconds: number | null;
};

/** How often the worker actually pulled, so "every 15s" and "every 5min" stop being guesses. */
export const WHATSAPP_PULL_SQL = `
  SELECT max(at) AS last_pull_at,
         count(*)::int AS pull_count_1h,
         round(extract(epoch FROM (now()-max(at))))::int AS pull_age_seconds
    FROM gymos.whatsapp_pull_probe
   WHERE at > now() - interval '1 hour'`;

export type WhatsappHealthBlock = {
  last_run_at: string | null;
  last_run_status: string | null;
  last_run_source: string | null;
  last_run_age_seconds: number | null;
  last_sent: number | null;
  outbox_last_sent_at: string | null;
  outbox_sent_24h: number;
  pending_due: number;
  oldest_pending_minutes: number | null;
  last_pull_at: string | null;
  pull_count_1h: number;
  pull_age_seconds: number | null;
  send_state: 'ok' | 'degraded' | 'unknown';
};

/** One aggregate over the send path, scoped to clubs that actually have a WPPConnect session. */
export const WHATSAPP_OUTBOX_SQL = `
  SELECT count(*) FILTER (WHERE o.status='pending' AND o.scheduled_at<=now())::int AS pending_due,
         round(extract(epoch FROM (now()-min(o.scheduled_at) FILTER (WHERE o.status='pending' AND o.scheduled_at<=now())))/60)::int AS oldest_pending_minutes,
         max(o.sent_at) AS last_sent_at,
         count(*) FILTER (WHERE o.status='sent' AND o.sent_at>now()-interval '24 hours')::int AS sent_24h
    FROM gymos.whatsapp_outbox o
   WHERE o.owner_id IN (SELECT owner_id FROM gymos.whatsapp_provider_connections WHERE provider='wppconnect')`;

/**
 * Whether the send path is working, in one word a watchdog can act on.
 *
 * `degraded` wins over everything: work is due and nothing has gone out for an hour, which is the
 * state a club notices. `unknown` is when the probe itself is blind - no pull has ever been
 * recorded - because a health field that cannot say "I cannot see" reports health it does not have.
 */
export function whatsappSendState(block: Omit<WhatsappHealthBlock, 'send_state'>): 'ok' | 'degraded' | 'unknown' {
  const lastSent = block.outbox_last_sent_at ? Date.parse(block.outbox_last_sent_at) : NaN;
  if (block.pending_due > 0 && (Number.isNaN(lastSent) || Date.now() - lastSent > 3600_000)) return 'degraded';
  if (block.last_pull_at === null) return 'unknown';
  return 'ok';
}

export function whatsappHealth(
  run: CronRunTrace | null,
  outbox: WhatsappOutboxSummary | null,
  pull: WhatsappPullProbe | null = null,
): WhatsappHealthBlock {
  const block = {
    last_run_at: run?.last_finished_at ?? run?.last_started_at ?? null,
    last_run_status: run?.last_status ?? null,
    last_run_source: run?.last_source ?? null,
    last_run_age_seconds: typeof run?.age_seconds === 'number' ? run.age_seconds : null,
    last_sent: typeof run?.last_sent === 'number' ? run.last_sent : null,
    outbox_last_sent_at: outbox?.last_sent_at ?? null,
    outbox_sent_24h: Number(outbox?.sent_24h ?? 0),
    pending_due: Number(outbox?.pending_due ?? 0),
    oldest_pending_minutes: typeof outbox?.oldest_pending_minutes === 'number' ? outbox.oldest_pending_minutes : null,
    last_pull_at: pull?.last_pull_at ?? null,
    pull_count_1h: Number(pull?.pull_count_1h ?? 0),
    pull_age_seconds: typeof pull?.pull_age_seconds === 'number' ? pull.pull_age_seconds : null,
  };
  return {...block, send_state: whatsappSendState(block)};
}
