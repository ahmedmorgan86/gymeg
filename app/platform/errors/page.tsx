import { redirect, notFound } from 'next/navigation';
import { authState } from '../../chatgpt-auth';
import ServiceDown from '../../service-down';
import { commercialEnabled } from '../../lib/commercial';
import { platformAuthority } from '../../lib/platform-authority';
import { readAppErrors } from '../../lib/app-errors';
import styles from '../platform-board.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'GymEG — Errors', robots: { index: false, follow: false } };

const stamp = (iso: string, ar: boolean) =>
  new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso));

/**
 * The platform owner's error board. Worst first, one row per distinct failure per
 * build, with the club, the screen and the build beside it, so a break is read here
 * instead of arriving as a screenshot on WhatsApp. Platform admins only.
 */
export default async function ErrorsPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, outage } = await authState();
  if (outage) return <ServiceDown />;
  if (!user) redirect('/support-login');
  if (!commercialEnabled() || !(await platformAuthority(user))) notFound();
  const ar = (await searchParams)?.lang !== 'en';
  const t = (a: string, e: string) => (ar ? a : e);
  const rows = await readAppErrors(user);
  const total = rows.reduce((sum, row) => sum + row.hits, 0);
  const clubs = new Set(rows.map((row) => row.club).filter(Boolean));

  return (
    <main dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'} className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1>{t('لوحة الأخطاء', 'Error board')}</h1>
          <p>
            {t(
              'كل عطل غير متوقع وصل من التطبيق، الأكثر تكرارًا أولًا، بالنادي والشاشة والإصدار.',
              'Every uncaught failure the app reported, most frequent first, with club, screen and build.',
            )}
          </p>
        </div>
        <nav className={styles.links}>
          <a href={`/platform/errors?lang=${ar ? 'en' : 'ar'}`}>{t('English', 'العربية')}</a>
          <a href="/platform">{t('لوحة المنصة', 'Platform panel')}</a>
          <a href="/platform/health">{t('صحة الأندية', 'Club health')}</a>
        </nav>
      </header>

      <section className={styles.cards} aria-label={t('ملخص', 'Summary')}>
        <div className={styles.card}>
          <span>{t('مرات التكرار (14 يومًا)', 'Occurrences (14 days)')}</span>
          <b>{total}</b>
        </div>
        <div className={styles.card}>
          <span>{t('أعطال مختلفة', 'Distinct failures')}</span>
          <b>{rows.length}</b>
        </div>
        <div className={styles.card}>
          <span>{t('أندية متأثرة', 'Clubs affected')}</span>
          <b>{clubs.size}</b>
        </div>
      </section>

      {rows.length === 0 ? (
        <p className={styles.empty}>
          {t('لا أخطاء مسجلة في آخر 14 يومًا.', 'No errors recorded in the last 14 days.')}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t('التكرار', 'Hits')}</th>
                <th>{t('النادي', 'Club')}</th>
                <th>{t('الشاشة', 'Screen')}</th>
                <th>{t('الإصدار', 'Build')}</th>
                <th>{t('الرسالة', 'Message')}</th>
                <th>{t('آخر مرة', 'Last seen')}</th>
                <th>{t('أول مرة', 'First seen')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={row.hits >= 25 ? styles.hot : undefined}>
                  <td className={styles.hits}>{row.hits}</td>
                  <td>{row.club || t('بدون نادٍ', 'No club')}</td>
                  <td className={styles.mono}>{row.screen}</td>
                  <td className={styles.mono}>{row.build ? row.build.slice(0, 12) : '—'}</td>
                  <td>
                    <span className={styles.kind}>{row.kind}</span> {row.message}
                    {row.stack ? (
                      <details>
                        <summary>{t('التفاصيل', 'Stack')}</summary>
                        <pre className={styles.stack}>{row.stack}</pre>
                      </details>
                    ) : null}
                  </td>
                  <td>{stamp(row.lastSeen, ar)}</td>
                  <td>{stamp(row.firstSeen, ar)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.note}>
        {t(
          'كل نادٍ يقدر يسجل 15 عطلًا جديدًا في اليوم؛ التكرار على عطل معروف لا يستهلك الحد.',
          'Each club can file 15 new failures a day; repeats of a known failure do not use the cap.',
        )}
      </p>
    </main>
  );
}
