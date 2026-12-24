"use client";
import {consistencyStrip} from './lib/visit-consistency';

/**
 * The strip reception sees on a member card: the last eight weeks as filled or empty
 * bars, and one word when the member is drifting. It is built from the visits already
 * in the console's workspace, so opening a member costs no extra read, and it exists
 * so a member who is slipping is visible before the renewal call rather than after it.
 */
export default function ConsistencyStrip({
  days,
  today,
  ar,
  compact = false,
}: {
  /** Absent when the packet left the collection out: no strip is honest, an empty one is not. */
  days?: string[];
  today: string;
  ar: boolean;
  /** In a member list the bars are all that fits; the words live in the member's file. */
  compact?: boolean;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  if (!days) return null;
  const strip = consistencyStrip(days, today, 8);
  const label =
    strip.state === 'none'
      ? t('لا زيارات بعد', 'No visits yet')
      : strip.state === 'drifting'
        ? t('منقطع', 'Drifting')
        : t('منتظم', 'Steady');
  const detail =
    strip.gapDays === null
      ? t('لم يسجّل حضورًا بعد', 'Has not checked in yet')
      : strip.gapDays === 0
        ? t('حضر اليوم', 'Visited today')
        : t(`آخر زيارة قبل ${strip.gapDays} يومًا`, `Last visit ${strip.gapDays} days ago`);
  return (
    <div className="consistency-strip" data-state={strip.state} data-compact={compact ? '1' : undefined} role="group" title={`${t('حضور آخر 8 أسابيع', 'Attendance over the last 8 weeks')} — ${label} · ${detail}`} aria-label={compact ? `${t('انتظام الحضور', 'Visit consistency')}: ${label} — ${detail}` : t('انتظام الحضور', 'Visit consistency')}>
      <span className="consistency-strip-bars" aria-hidden="true">
        {strip.weeks.map((filled, index) => (
          <i key={index} data-filled={filled ? '1' : '0'} />
        ))}
      </span>
      {!compact && (
        <span className="consistency-strip-text">
          <b>{label}</b>
          <small>
            {detail} · {ar ? `${strip.recent} زيارة في 4 أسابيع` : `${strip.recent} visits in 4 weeks`}
          </small>
        </span>
      )}
    </div>
  );
}
