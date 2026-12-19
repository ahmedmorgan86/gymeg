import { redirect, notFound } from 'next/navigation';
import { authState } from '../../chatgpt-auth';
import ServiceDown from '../../service-down';
import { commercialEnabled } from '../../lib/commercial';
import { platformAuthority } from '../../lib/platform-authority';
import { readClubHealth } from '../../lib/club-health';
import styles from '../platform-board.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'GymEG — Club health', robots: { index: false, follow: false } };

const stamp = (iso: string | null, ar: boolean) =>
  iso
    ? new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Africa/Cairo',
      }).format(new Date(iso))
    : '—';

/**
 * Every club, worst first: when its console was last used, how many members and
 * invoices the last seven days brought, and how many assistant questions went
 * unanswered. The point is to call a club owner before the renewal is lost, not after.
 *
 * "Last console activity" is the last write from that club's console (the owner's
 * own decision: a real login is not recorded anywhere, and adding a write on every
 * page load to record one is not worth the egress).
 */
export default async function HealthPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, outage } = await authState();
  if (outage) return <ServiceDown />;
  if (!user) redirect('/support-login');
  if (!commercialEnabled() || !(await platformAuthority(user))) notFound();
  const ar = (await searchParams)?.lang !== 'en';
  const t = (a: string, e: string) => (ar ? a : e);
  const rows = await readClubHealth(user);
  const quiet = rows.filter((row) => row.quietDays === null || row.quietDays >= 7).length;
  const idle = rows.filter((row) => row.invoices === 0).length;

  return (
    <main dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'} className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1>{t('صحة الأندية', 'Club health')}</h1>
          <p>
            {t(
              'كل نادي: آخر نشاط في اللوحة، أعضاء جداد وفواتير آخر 7 أيام، وأسئلة المساعد اللي محدش جاوبها. الأكثر هدوءًا أولًا.',
              'Each club: last console activity, members added and invoices issued in the last 7 days, and assistant questions left unanswered. Quietest first.',
            )}
          </p>
        </div>
        <nav className={styles.links}>
          <a href={`/platform/health?lang=${ar ? 'en' : 'ar'}`}>{t('English', 'العربية')}</a>
          <a href="/platform">{t('لوحة المنصة', 'Platform panel')}</a>
          <a href="/platform/errors">{t('لوحة الأخطاء', 'Error board')}</a>
        </nav>
      </header>

      <section className={styles.cards} aria-label={t('ملخص', 'Summary')}>
        <div className={styles.card}>
          <span>{t('أندية', 'Clubs')}</span>
          <b>{rows.length}</b>
        </div>
        <div className={styles.card}>
          <span>{t('هادية 7 أيام أو أكثر', 'Quiet for 7+ days')}</span>
          <b>{quiet}</b>
        </div>
        <div className={styles.card}>
          <span>{t('بدون فواتير هذا الأسبوع', 'No invoices this week')}</span>
          <b>{idle}</b>
        </div>
      </section>

      {rows.length === 0 ? (
        <p className={styles.empty}>{t('لا أندية مسجلة بعد.', 'No clubs registered yet.')}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t('النادي', 'Club')}</th>
                <th>{t('آخر نشاط في اللوحة', 'Last console activity')}</th>
                <th>{t('أيام هدوء', 'Quiet days')}</th>
                <th>{t('أعضاء جدد (7 أيام)', 'Members added (7d)')}</th>
                <th>{t('فواتير (7 أيام)', 'Invoices (7d)')}</th>
                <th>{t('أسئلة بلا إجابة', 'Unanswered questions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.tenantId} className={(row.quietDays === null || row.quietDays >= 14) ? styles.hot : undefined}>
                  <td>{row.club}</td>
                  <td>{stamp(row.lastActivity, ar)}</td>
                  <td className={styles.hits}>{row.quietDays ?? t('لم يُستخدم', 'Never')}</td>
                  <td className={styles.hits}>{row.membersAdded}</td>
                  <td className={styles.hits}>{row.invoices}</td>
                  <td className={styles.hits}>{row.unanswered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.note}>
        {t(
          'آخر نشاط = آخر كتابة من لوحة النادي. «أسئلة بلا إجابة» = أسئلة رد عليها دليل الشاشات لأن المساعد معرفش يجاوب.',
          'Last activity = the last write from that club console. Unanswered questions = questions the screen guide had to answer because the assistant could not.',
        )}
      </p>
    </main>
  );
}
