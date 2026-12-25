'use client';
import {Activity, AlertTriangle, CalendarClock, ChevronLeft, Clock, UserCheck, Users, Wallet} from 'lucide-react';
import type {ReactNode} from 'react';
import type {GymState, Member} from './lib/domain';
import {branchTotals} from './lib/branch-totals';
import {branchMembers, REAL_SCOPE} from './lib/member-scope.ts';
import {membershipIssue, outstanding} from './lib/extensions';
import {displayTime} from './lib/display-date';
import {paymentMethodLabel} from './lib/payment-method';
import styles from './club-board.module.css';

// His dashboard, in his order (design kit v2, 23 December 2026).
//
// The definitions, written here so the code can be checked against them:
// 1. داخل النادي الآن = members with a visit today that has no leftAt yet. The denominator is the
//    branch's ACTIVE members (membershipIssue === null), not a capacity: the product has no
//    capacity field and a club must never fill one in to draw a bar. When the active count is 0 the
//    number stands alone with no bar.
// 2. الخزنة والإيرادات اليومية = payments today that are not voided, split by method, with the
//    day's expenses beside them.
// 3. مستحقات معلقة = the branch's outstanding balance, from the same totals the console already
//    uses (branchTotals), never a second calculation.
// 4. الحاضرون الآن = the open visits themselves, longest inside first.
// 5. جدول الحصص المتبقية اليوم = classes for this branch today that are not cancelled and have not
//    started yet.
// 6. تنبيهات تحتاج متابعة = failed/awaiting renewals, memberships ending within 48 hours, and
//    members with no attendance for three weeks (derived from visits; there is no separate flag).
const DAY = 86400000;

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / DAY);
}

export default function ClubBoard({
  state,
  branch,
  today,
  ar,
  visitsOmitted = false,
  onTask,
  monthlySummary,
  canSeeMoney = true,
  canCollect = true,
  canCheckin = true,
  canAdd = true,
}: {
  state: GymState;
  branch: string;
  today: string;
  ar: boolean;
  /** The packet left `visits` out: the count is unknown, never zero. */
  visitsOmitted?: boolean;
  onTask?: (task: 'collect' | 'checkin' | 'classes' | 'members') => void;
  // The control room's month figures, kept inside the cash card rather than beside the cards.
  // The month's three gauges are NOT in here: a card titled cash that also holds a mini dashboard
  // reads as several things at once, so they sit in their own strip under the cards.
  monthlySummary?: ReactNode;
  // False when the packet did not carry money for this role (see moneyVisible in
  // workspace-packet.ts, the one rule the server strips by). A card that prints 0 because the
  // data was withheld reads as "nobody owes anything", so it says what it actually is instead,
  // in the card's own voice, and offers no button it cannot honour.
  canSeeMoney?: boolean;
  // The dues tab is owner/manager work (duesTabVisible in access.ts). A role that may see the
  // figure but cannot open the tab gets the number and no button, so nothing on this card fails.
  canCollect?: boolean;
  // The two board actions belong to whoever may actually do them: a role that cannot check a
  // member in or add one gets no button that opens a dialog it is not allowed to use.
  canCheckin?: boolean;
  canAdd?: boolean;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const money = (minor: number) =>
    new Intl.NumberFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', {
      style: 'currency',
      currency: state.settings.currency,
      maximumFractionDigits: 0,
    }).format(minor / 100);

  const row = branchTotals(state, today).find((r) => r.id === branch);
  // The member screen is where this card's denominator is checked, so it is the count that wins:
  // that screen counts demo members in and archived members out (its own label says so), and the
  // home must not say "0 of 8" while it says "12 active". Same scope, same definition.
  const members = branchMembers(state, branch, {demo: true, archived: false});
  const activeCount = members.filter((m) => membershipIssue(state, m, today) === null).length;

  const inside = state.visits
    .filter((v) => v.branch === branch && v.day === today && !v.leftAt)
    .sort((a, b) => a.at.localeCompare(b.at));

  const paidToday = state.payments.filter((p) => p.branch === branch && p.day === today && !p.voided);
  const collected = paidToday.reduce((sum, p) => sum + p.minor, 0);
  const byMethod = paidToday.reduce<Record<string, number>>((acc, p) => {
    acc[p.method] = (acc[p.method] ?? 0) + p.minor;
    return acc;
  }, {});

  const now = new Date().toISOString();
  const remaining = state.classes
    .filter((c) => c.branch === branch && !c.cancelled && c.at.slice(0, 10) === today && c.at > now)
    .sort((a, b) => a.at.localeCompare(b.at));

  const lastVisit = new Map<string, string>();
  for (const v of state.visits) {
    if (v.branch !== branch || v.day > today) continue;
    const previous = lastVisit.get(v.member);
    if (!previous || v.day > previous) lastVisit.set(v.member, v.day);
  }
  // The work list below is NOT the same population as the denominator above, and that is on
  // purpose: "in the club now" counts the members the members screen counts, but "needs
  // attention" is a list of jobs - who to call today - and a demo member is not a job. Do not
  // "fix" this back to one scope for consistency; a club cannot phone a sample record.
  const workList = branchMembers(state, branch, REAL_SCOPE);
  const failedRenewals = workList.filter((m) => m.awaitingSubscription);
  const endingSoon = workList.filter((m) => {
    const left = daysBetween(today, m.expires);
    return left >= 0 && left <= 2;
  });
  const absent = workList.filter((m) => {
    const last = lastVisit.get(m.id) ?? m.joined;
    return last < today && daysBetween(last, today) >= 21;
  });

  // His phone dues card names who owes what, so reception can collect from the card itself.
  // The rows are mobile-only (CSS); the desktop card keeps the total it has always shown.
  const duesRows = (() => {
    const byId = new Map(state.members.map((m) => [m.id, m]));
    const totals = new Map<string, {minor: number; due: string}>();
    for (const i of state.invoices ?? []) {
      if (i.voided || i.branch !== branch) continue;
      const m = byId.get(i.member);
      if (m?.archived) continue;
      const left = outstanding(state, i);
      if (left <= 0) continue;
      const seen = totals.get(i.member);
      totals.set(i.member, {minor: (seen?.minor ?? 0) + left, due: !seen || i.due < seen.due ? i.due : seen.due});
    }
    return [...totals.entries()]
      .sort((a, b) => b[1].minor - a[1].minor)
      .slice(0, 3)
      .map(([id, v]) => ({m: byId.get(id), minor: v.minor, late: Math.max(0, daysBetween(v.due, today))}));
  })();

  const bookings = remaining.reduce((n, c) => n + c.members.length, 0);
  const share = !visitsOmitted && activeCount > 0 ? Math.min(100, Math.round((inside.length / activeCount) * 100)) : 0;
  const name = (m: Member | undefined) => m?.name ?? t('عضو', 'Member');

  return (
    <section className={styles.board} aria-label={t('نظرة عامة على النادي', 'Club overview')}>
      <header className={styles.head}>
        <h2>{t('النوارة في النادي', 'The club at a glance')}</h2>
        <div className={styles.headActions}>
          {canCheckin && <button type="button" className={styles.primary} onClick={() => onTask?.('checkin')}>
            <UserCheck size={16}/>{t('تسجيل حضور سريع', 'Quick check-in')}
          </button>}
          {canAdd && <button type="button" className={styles.ghost} onClick={() => onTask?.('members')}>
            <Users size={16}/>{t('إضافة عضو جديد', 'Add a member')}
          </button>}
        </div>
      </header>

      <div className={styles.grid}>
        <article className={styles.card}>
          <h3><Activity size={16}/>{t('داخل النادي الآن', 'In the club now')}</h3>
          <p className={styles.figure}>
            {/* "0 / 12" reads as "12 من 0" in Arabic: the two numbers swap places for the reader
                because the slash carries no direction. Words carry it, so the card says
                «0 من 12» and needs no bidi trick. */}
            <b>{visitsOmitted ? '—' : inside.length}</b>
            {activeCount > 0 && <span> {t(`من ${activeCount}`, `of ${activeCount}`)}</span>}
          </p>
          <p className={styles.note}>
            {activeCount > 0
              ? t(`${share}% من الأعضاء النشطين`, `${share}% of active members`)
              : t('لا يوجد أعضاء نشطون مسجلون في هذا الفرع', 'No active members in this branch')}
          </p>
          {activeCount > 0 && (
            <div className={styles.bar}><i style={{width: `${share}%`}}/></div>
          )}
          {!visitsOmitted && inside.length > 0 && (
            <button type="button" className={styles.link} onClick={() => onTask?.('checkin')}>
              {t('آخر دخول', 'Last in')}: {displayTime(inside[inside.length - 1].at, ar, state.settings.timezone)}
              <ChevronLeft size={14}/>
            </button>
          )}
        </article>

        <article className={styles.card}>
          <h3><Wallet size={16}/>{t('الخزنة والإيرادات اليومية', 'The cash desk today')}</h3>
          {canSeeMoney ? <>
            <p className={styles.figure}><b>{money(collected)}</b></p>
            <p className={styles.note}>{t(`${paidToday.length} عملية اليوم`, `${paidToday.length} payments today`)}</p>
            <ul className={styles.split}>
              {Object.entries(byMethod).map(([method, minor]) => (
                <li key={method}><span>{paymentMethodLabel(method,ar)}</span><b>{money(minor)}</b></li>
              ))}
            </ul>
            {monthlySummary}
          </> : <p className={styles.note}>{t('مش متاح لدورك', 'Not available for your role')}</p>}
        </article>

        <article className={styles.card}>
          <h3><Clock size={16}/>{t('مستحقات معلقة', 'Outstanding dues')}</h3>
          {canSeeMoney ? <>
            <p className={styles.figure}><b>{money(row?.dues ?? 0)}</b></p>
            <p className={styles.note}>{t('على الأعضاء المتأخرين في هذا الفرع', 'owed by members in this branch')}</p>
            {duesRows.length > 0 && (
              <ul className={styles.duesRows}>
                {duesRows.map((r) => (
                  <li key={r.m?.id ?? r.minor}>
                    <span className={styles.avatar}>{(r.m?.name ?? '?').slice(0, 1)}</span>
                    <span className={styles.who}>
                      <b>{name(r.m)}</b>
                      <small>{r.late > 0 ? t(`متأخر ${r.late} يوم`, `${r.late} days late`) : t('مستحق الآن', 'Due now')}</small>
                    </span>
                    <b className={styles.amount}>{money(r.minor)}</b>
                    {canCollect && (
                      <button type="button" className={styles.ghost} onClick={() => onTask?.('collect')}>
                        {t('تحصيل', 'Collect')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canCollect && <button type="button" className={styles.ghost} onClick={() => onTask?.('collect')}>
              {t('تحصيل', 'Collect')}
            </button>}
          </> : <p className={styles.note}>{t('مش متاح لدورك', 'Not available for your role')}</p>}
        </article>

        <article className={styles.card}>
          <h3><Users size={16}/>{t('الحاضرون الآن', 'Inside right now')}</h3>
          {visitsOmitted ? (
            <p className={styles.note}>{t('حضور الفرع مش محمّل — افتح تبويب الحضور','Branch attendance is not loaded - open the Attendance tab')}</p>
          ) : inside.length === 0 ? (
            <p className={styles.note}>{t('لا أحد داخل النادي الآن', 'Nobody is inside right now')}</p>
          ) : (
            <ul className={styles.people}>
              {inside.slice(0, 5).map((v) => {
                const m = members.find((x) => x.id === v.member);
                const minutes = Math.max(0, Math.round((Date.parse(now) - Date.parse(v.at)) / 60000));
                return (
                  <li key={v.id}>
                    <span className={styles.avatar}>{(m?.name ?? '?').slice(0, 1)}</span>
                    <b>{name(m)}</b>
                    <small>{t(`${minutes} دقيقة`, `${minutes} min`)}</small>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <article className={styles.card}>
          <h3><CalendarClock size={16}/>{t('جدول الحصص المتبقية اليوم', 'Classes left today')}</h3>
          {remaining.length === 0 ? (
            <p className={styles.note}>{t('لا حصص متبقية اليوم', 'No classes left today')}</p>
          ) : (
            <>
              {/* His phone card carries the day's shape above the rows: how many classes are left
                  and how many bookings they hold. */}
              <p className={styles.note}>
                {t(`${remaining.length} حصص · ${bookings} حجز`, `${remaining.length} classes · ${bookings} booked`)}
              </p>
              <ul className={styles.classes}>
                {remaining.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    {/* The bar is the class's state, not decoration: full is red, anything else
                        keeps the club's purple. The board's third colour has no rule I can read,
                        so I did not invent one. */}
                    <i className={styles.classBar} data-full={c.members.length >= c.capacity} aria-hidden="true"/>
                    <b>{displayTime(c.at, ar, state.settings.timezone)}</b>
                    <span>{c.title}</span>
                    <small>{t(`${c.members.length} من ${c.capacity}`, `${c.members.length} of ${c.capacity}`)}</small>
                  </li>
                ))}
              </ul>
              <button type="button" className={styles.link} onClick={() => onTask?.('classes')}>
                {t('عرض الجدول الكامل', 'See the full schedule')}
                <ChevronLeft size={14}/>
              </button>
            </>
          )}
        </article>

        <article className={styles.card}>
          <h3><AlertTriangle size={16}/>{t('تنبيهات تحتاج متابعة', 'Needs attention')}</h3>
          <ul className={styles.alerts}>
            <li><b>{failedRenewals.length}</b>{t('تجديد لم يُفعّل', 'renewals not activated')}</li>
            <li><b>{endingSoon.length}</b>{t('ينتهي خلال 48 ساعة', 'ending within 48 hours')}</li>
            <li><b>{absent.length}</b>{t('غائب 3 أسابيع', 'absent for 3 weeks')}</li>
          </ul>
        </article>
      </div>
    </section>
  );
}
