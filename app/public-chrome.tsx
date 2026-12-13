import Link from 'next/link';
import SiteBadge from './site-badge';
import styles from './public-chrome.module.css';

// The header and footer the public pages share outside the home page. Plain markup with no state,
// so a server page and a client page can both use them, in either language.

const t = (en: boolean, ar: string, enText: string) => (en ? enText : ar);

export function PublicHeader({en, otherHref}: {en: boolean; otherHref?: string}) {
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href={en ? '/en/about' : '/'}>
        <span>GymEG<small>{t(en, 'نظام إدارة الجيم', 'GYM MANAGEMENT')}</small></span>
      </Link>
      <nav className={styles.nav} aria-label={t(en, 'القائمة الرئيسية', 'Main navigation')}>
        <Link href={en ? '/en/features' : '/features'}>{t(en, 'الميزات', 'Features')}</Link>
        <Link href={en ? '/en/pricing' : '/pricing'}>{t(en, 'الباقات', 'Pricing')}</Link>
        <Link href={en ? '/en' : '/'}>{t(en, 'الرئيسية', 'Home')}</Link>
        <Link href={en ? '/sign-in?lang=en' : '/sign-in'}>{t(en, 'تسجيل الدخول', 'Sign in')}</Link>
        {otherHref ? (
          <Link className={styles.lang} href={otherHref} hrefLang={en ? 'ar' : 'en'}>{en ? 'عربي' : 'English'}</Link>
        ) : null}
      </nav>
    </header>
  );
}

export function PublicFooter({en}: {en: boolean}) {
  return (
    <footer className={styles.footer}>
      <div>
        <SiteBadge />
      </div>
      <div>
        <Link href="/member">{t(en, 'دخول العضو', 'Member sign-in')}</Link>
        <Link href="/member-preview">{t(en, 'معاينة تطبيق العضو', 'Member preview')}</Link>
        <Link href={'/terms' + (en ? '?lang=en' : '')}>{t(en, 'شروط الخدمة', 'Terms of Service')}</Link>
        <Link href={'/privacy' + (en ? '?lang=en' : '')}>{t(en, 'سياسة الخصوصية', 'Privacy Policy')}</Link>
        <span>© {new Date().getUTCFullYear()} GymEG</span>
      </div>
    </footer>
  );
}

export function PublicChrome({en, otherHref, children}: {en: boolean; otherHref?: string; children: React.ReactNode}) {
  return (
    <div className={styles.page} dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>
      <PublicHeader en={en} otherHref={otherHref} />
      <div className={styles.body}>{children}</div>
      <PublicFooter en={en} />
    </div>
  );
}
