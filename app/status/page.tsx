import type { Metadata } from 'next';
import Link from 'next/link';
import { readStatus } from '../lib/status';
import styles from './status.module.css';
import PublicThemeSync from '../public-theme-sync';

// The check itself is cached for a minute in app/lib/status.ts, so this page is
// public and cheap: it reads the same readiness the health check runs and the
// incidents those checks recorded. It is deliberately not in the sitemap and not
// indexable, so the public pages the site advertises do not change.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'GymEG — Status',
  robots: { index: false, follow: false },
};

const stamp = (iso: string, ar: boolean) =>
  new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso));

const duration = (from: string, to: string) => {
  const minutes = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
};

export default async function StatusPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const ar = (await searchParams)?.lang !== 'en';
  const t = (a: string, e: string) => (ar ? a : e);
  const status = await readStatus();
  const label =
    status.state === 'operational'
      ? t('كل الأنظمة تعمل', 'All systems operational')
      : status.state === 'degraded'
        ? t('بطء أو عطل جزئي', 'Slow or partially down')
        : t('الخدمة متوقفة', 'Service is down');
  return (
    <main dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'} className={styles.page}>
      <PublicThemeSync/>
      <div className={styles.shell}>
        <header className={styles.head}>
          <Link href="/" className={styles.brand}>
            GymEG
          </Link>
          <a className={styles.lang} href={`/status?lang=${ar ? 'en' : 'ar'}`}>
            {t('English', 'العربية')}
          </a>
        </header>

        <section className={styles.state} data-state={status.state} role="status" aria-live="polite">
          <span className={styles.dot} aria-hidden="true" />
          <div>
            <h1>{label}</h1>
            <p>
              {t('آخر فحص: ', 'Checked: ')}
              {stamp(status.checkedAt, ar)}
            </p>
          </div>
        </section>

        {status.openIncident && (
          <section className={styles.open} aria-label={t('عطل جارٍ', 'Ongoing incident')}>
            <h2>{t('عطل جارٍ الآن', 'Ongoing incident')}</h2>
            <p>
              {status.openIncident.kind === 'slow'
                ? t('الموقع يستجيب ببطء.', 'The site is responding slowly.')
                : t('الموقع لا يستجيب.', 'The site is not responding.')}{' '}
              {t('بدأ ', 'Started ')}
              {stamp(status.openIncident.startedAt, ar)}
            </p>
          </section>
        )}

        <section aria-labelledby="incidents">
          <h2 id="incidents" className={styles.h2}>
            {t('آخر 3 أعطال', 'Last 3 incidents')}
          </h2>
          {status.incidents.length === 0 ? (
            <p className={styles.none}>{t('لا أعطال مسجلة.', 'No incidents recorded.')}</p>
          ) : (
            <ul className={styles.list}>
              {status.incidents.map((incident) => (
                <li key={incident.startedAt}>
                  <b>{incident.kind === 'slow' ? t('بطء', 'Slow') : t('توقف', 'Down')}</b>
                  <span>
                    {stamp(incident.startedAt, ar)}
                    {incident.endedAt ? ` → ${stamp(incident.endedAt, ar)}` : ''}
                  </span>
                  <small>
                    {incident.endedAt
                      ? t(`المدة ${duration(incident.startedAt, incident.endedAt)}`, `Lasted ${duration(incident.startedAt, incident.endedAt)}`)
                      : t('جارٍ', 'Ongoing')}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <footer className={styles.foot}>
          {t(
            'الحالة تُقرأ من فحص الخدمة نفسه الذي يرسل تنبيهات المالك، مرة كل دقيقة كحد أقصى.',
            'Status is read from the same service check that alerts the owner, at most once a minute.',
          )}
        </footer>
      </div>
    </main>
  );
}
