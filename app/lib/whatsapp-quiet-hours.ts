import { CLUB_TIMEZONE } from './club-day.ts';

/**
 * No window by default: automated messages go at any hour, which is what the owner
 * asked for. A club that wants one sets its own window in club settings; the
 * default here is the whole day so that nothing is ever held unless a club says so.
 */
export const AUTOMATED_WHATSAPP_WINDOW = { start: 0, end: 24 } as const;

export type QuietWindow = { start: number; end: number };

/**
 * The club's own automated-message window. A club may set one in club settings;
 * anything missing or nonsensical falls back to the default, which is the whole
 * day, so a broken setting can never hold every automated message silently.
 */
export function quietWindowFor(settings: { whatsappQuietHours?: { start?: unknown; end?: unknown } } | null | undefined): QuietWindow {
  const raw = settings?.whatsappQuietHours;
  const start = Number(raw?.start);
  const end = Number(raw?.end);
  const valid =
    Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= 24 && start < end;
  return valid ? { start, end } : { start: AUTOMATED_WHATSAPP_WINDOW.start, end: AUTOMATED_WHATSAPP_WINDOW.end };
}

export function automatedWhatsAppAllowed(
  at: Date | number | string = Date.now(),
  timezone = CLUB_TIMEZONE,
  window: QuietWindow = AUTOMATED_WHATSAPP_WINDOW,
) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(at)));
  return hour >= window.start && hour < window.end;
}

/**
 * The same decision for a stored outbox row, so a message held overnight can be
 * shown to be delivered once the window opens instead of dropped. Kept here, next
 * to the SQL predicate below, so the two cannot drift apart silently.
 */
export function heldAutomatedRowDeliverable(
  row: { automated: boolean; scheduledAt: string | Date },
  at: Date | number | string = Date.now(),
  timezone = CLUB_TIMEZONE,
  window: QuietWindow = AUTOMATED_WHATSAPP_WINDOW,
) {
  if (!row.automated) return true; // a manual send is the manager's own decision
  if (new Date(row.scheduledAt).getTime() > new Date(at).getTime()) return false; // not due yet
  return automatedWhatsAppAllowed(at, timezone, window);
}

/**
 * SQL form of the same rule, for the worker pull query. Reads the club's window
 * and timezone straight from its stored settings, so a club that never saved one
 * gets the whole day, the same default the sender uses, without a migration or a
 * second source of truth.
 * `alias` is the outbox alias and `settings` the gym_states alias.
 */
export function quietHoursSql(alias: string, settings: string) {
  const hour = `EXTRACT(hour FROM (now() AT TIME ZONE COALESCE(${settings}.payload::jsonb #>> '{settings,timezone}', '${CLUB_TIMEZONE}')))`;
  const start = `COALESCE(NULLIF(${settings}.payload::jsonb #>> '{settings,whatsappQuietHours,start}','')::int, ${AUTOMATED_WHATSAPP_WINDOW.start})`;
  const end = `COALESCE(NULLIF(${settings}.payload::jsonb #>> '{settings,whatsappQuietHours,end}','')::int, ${AUTOMATED_WHATSAPP_WINDOW.end})`;
  return `(${hour} >= ${start} AND ${hour} < ${end})`;
}

/**
 * The pull route's decision for one outbox row: an automated row is only takeable when
 * the club's settings row was actually found AND its window is open. The settings row
 * check is the point: without it a club whose state row the join missed would fall back
 * to the default window and be sent at any hour. Manual rows are unaffected.
 */
export function automatedRowWindowOk(outbox = 'o', settings = 's') {
  return `(NOT (${AUTOMATED_WPP_ROW}) OR (${settings}.user_id IS NOT NULL AND ${quietHoursSql(outbox, settings)}))`;
}

// WPP's legacy automated jobs share message_type='rule' with direct sends.
// The rule/pulse/kind payload fields distinguish the old automated jobs; an
// explicit source on new rows makes the boundary independent of the template.
export const AUTOMATED_WPP_ROW = `(o.message_type = 'rule' AND (
  o.payload->>'source' = 'automation' OR o.payload ? 'rule' OR o.payload ? 'pulse'
  OR (o.payload ? 'kind' AND o.payload->>'kind' <> 'invoice')
)) IS TRUE`;
