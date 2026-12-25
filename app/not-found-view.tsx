'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect} from 'react';
import {PublicChrome} from './public-chrome';
import styles from './not-found.module.css';

// The 404 follows the address that failed: a missing /en/... page answers in English, everything
// else in Arabic, and both carry the same header and footer as the rest of the public site.

export default function NotFoundView() {
  const pathname = usePathname() || '';
  // 25 December 2026: an unmatched path under /en/ was answered by the root not-found, whose title is
  // Arabic, above an English heading (measured on /en/zzz-nope: lang=en, dir=ltr, English h1, Arabic
  // <title>). A segment-level not-found does not catch an address that matches no route at all, so the
  // view sets the title from the path it is standing on.
  useEffect(() => {
    const en = pathname === '/en' || pathname.startsWith('/en/');
    const title = en ? 'Page not found — GymEG' : 'الصفحة غير موجودة — GymEG';
    document.title = title;
    // The route's own metadata is applied during hydration and wins over an effect that ran before
    // it (measured on /en/zzz-nope: the effect set the English title and it reverted to Arabic). The
    // static title is gone from not-found.tsx, and this re-asserts once the hydration pass is done.
    const later = window.setTimeout(() => { if (document.title !== title) document.title = title; }, 300);
    return () => window.clearTimeout(later);
  }, [pathname]);
  const en = pathname === '/en' || pathname.startsWith('/en/');
  const t = (ar: string, enText: string) => (en ? enText : ar);
  return (
    <PublicChrome en={en} current={pathname}>
      <main className={styles.wrap}>
        <p className={styles.code}>404</p>
        <h1 className={styles.title}>{t('الصفحة غير موجودة', 'This page could not be found')}</h1>
        <p className={styles.text}>
          {t(
            'الرابط اللي فتحته غلط أو اتشال. تقدر ترجع للرئيسية، أو تفتح ناديك من «أنديتي».',
            'The link you opened is wrong or no longer exists. Go back to the home page, or open your club from “My clubs”.'
          )}
        </p>
        <div className={styles.actions}>
          <Link prefetch={false} className={styles.primary} href={en ? '/en' : '/'}>{t('العودة للرئيسية', 'Back to home')}</Link>
          <Link prefetch={false} className={styles.secondary} href={en ? '/sign-in?lang=en' : '/clubs'}>
            {t('أنديتي', 'Sign in')}
          </Link>
        </div>
      </main>
    </PublicChrome>
  );
}
