'use client';
import {usePathname} from 'next/navigation';
import {PublicChrome} from './public-chrome';
import styles from './not-found.module.css';

/**
 * What a visitor sees on an origin that is not the data origin.
 *
 * Vercel is the fallback host, and its database is not the live one: it stopped
 * receiving writes when production moved to the box. Rendering the real app there
 * would let someone check a member in against days-old data and believe it worked.
 * So the fallback says, in plain words, that the service is being brought back, and
 * offers nothing that could be mistaken for a working screen.
 */
export default function MaintenanceView() {
  const pathname = usePathname() || '';
  const en = pathname === '/en' || pathname.startsWith('/en/');
  const t = (ar: string, enText: string) => (en ? enText : ar);
  return (
    <PublicChrome en={en} current={pathname}>
      <main className={styles.wrap}>
        <p className={styles.code}>{t('صيانة', 'Maintenance')}</p>
        <h1 className={styles.title}>{t('الموقع بيتحدّث دلوقتي', 'GymEG is being brought back up')}</h1>
        <p className={styles.text}>
          {t(
            'الخدمة متوقفة مؤقتًا وإحنا بنرجّعها. مفيش أي عملية اتحفظت من هنا، ومحاولة الدخول دلوقتي مش هتفتح بيانات قديمة.',
            'The service is paused while we bring it back. Nothing entered here was saved, and signing in now will not open old records.'
          )}
        </p>
        <p className={styles.text}>
          {t(
            'جرّب تحديث الصفحة بعد دقائق. لو محتاج حد دلوقتي، كلّم استقبال ناديك.',
            'Try refreshing in a few minutes. If you need someone now, call your club reception.'
          )}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => location.reload()}>
            {t('حدّث الصفحة', 'Refresh')}
          </button>
        </div>
      </main>
    </PublicChrome>
  );
}
