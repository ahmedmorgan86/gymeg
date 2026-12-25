"use client";
import {visitConsistency} from '../lib/visit-consistency';
import {arabicCount} from '../lib/arabic-count';

/**
 * The member's own consistency: a twelve-week grid of their visits, with the two
 * numbers that answer "how am I doing" (visits this month, current streak). Drawn
 * from the visits the member app already loads, so it costs no extra request.
 */
const dayOf = (now: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

export default function MemberConsistency({
  days,
  now,
  timeZone,
  ar,
}: {
  days: string[];
  now: string;
  timeZone: string;
  ar: boolean;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  let today = '';
  try {
    today = dayOf(now, timeZone);
  } catch {
    today = new Date(now).toISOString().slice(0, 10);
  }
  // A member with no visits at all was getting the full twelve-week grid: about 84 empty squares
  // 301px tall on a 390 screen, with "no attendance recorded yet" underneath it. A brand-new member
  // - the first screen a club's customer ever sees - read a large empty box before the sentence that
  // explained it. InBodyProgress already returns nothing in this state; this is the same rule.
  if (!days.length) {
    return (
      <section className="member-consistency" aria-label={t('خريطة الالتزام','Consistency')}>
        <p className="member-consistency-empty">
          {t('لسه مفيش حضور مسجل — أول زيارة تبدأ السلسلة.','No attendance recorded yet — your first visit starts the streak.')}
        </p>
      </section>
    );
  }
  const grid = visitConsistency(days, today, 12);
  const streak = grid.streakWeeks;
  return (
    <section className="member-consistency" aria-label={t('خريطة الالتزام','Consistency')}>
      <header>
        <h3>{t('التزامك في 12 أسبوع','Your last 12 weeks')}</h3>
        <p>{t('كل مربع يوم؛ الملون يوم حضرت فيه.','Each square is a day; filled means you trained.')}</p>
      </header>
      <div className="member-consistency-grid" role="img" aria-label={t('شبكة 12 أسبوعًا من الحضور','Twelve-week attendance grid')}>
        {grid.weeks.map((week) => (
          <div key={week.start} className="member-consistency-week">
            {week.days.map((filled, index) => (
              <span key={index} data-filled={filled ? '1' : '0'} aria-hidden="true" />
            ))}
          </div>
        ))}
      </div>
      <dl className="member-consistency-numbers">
        <div>
          <dt>{t('زيارات هذا الشهر','Visits this month')}</dt>
          <dd>{ar ? arabicCount(grid.visitsThisMonth, { one: '1 زيارة', two: 'زيارتان', few: 'زيارات', many: 'زيارة' }) : grid.visitsThisMonth}</dd>
        </div>
        <div>
          <dt>{t('السلسلة الحالية','Current streak')}</dt>
          <dd>
            {streak === 0
              ? t('ابدأ هذا الأسبوع','Start this week')
              : ar
                ? arabicCount(streak, { one: '1 أسبوع', two: 'أسبوعان', few: 'أسابيع', many: 'أسبوعًا' })
                : `${streak} ${streak === 1 ? 'week' : 'weeks'}`}
          </dd>
        </div>
      </dl>
      {grid.gapDays !== null && grid.gapDays >= 10 && (
        <p className="member-consistency-nudge">
          {t(
            `آخر زيارة كانت قبل ${grid.gapDays} يومًا — نحب نشوفك قريب.`,
            `Last visit was ${grid.gapDays} days ago — we would love to see you soon.`,
          )}
        </p>
      )}
    </section>
  );
}
