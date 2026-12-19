import Link from 'next/link';
import SiteBadge from './site-badge';
import PublicThemeSync from './public-theme-sync';
import styles from './public-chrome.module.css';

// The header and footer the public pages share outside the home page. Plain markup with no state,
// so a server page and a client page can both use them, in either language.

const t = (en: boolean, ar: string, enText: string) => (en ? enText : ar);

export function PublicHeader({en, otherHref, current}: {en: boolean; otherHref?: string; current?: string}) {
  // current is the path of the page that is rendering this header, when the page knows it. A link
  // to that same path is the page you are on, which aria-current says out loud; every other link
  // stays unmarked, so a page none of these links point at renders exactly as before.
  const links = [
    {href: en ? '/en/features' : '/features', label: t(en, 'الميزات', 'Features')},
    {href: en ? '/en/pricing' : '/pricing', label: t(en, 'الباقات', 'Pricing')},
    {href: en ? '/en' : '/', label: t(en, 'الرئيسية', 'Home')},
    {href: en ? '/sign-in?lang=en' : '/sign-in', label: t(en, 'تسجيل الدخول', 'Sign in')}
  ];
  return (
    <header className={styles.header}>
      <PublicThemeSync/>
      <Link className={styles.brand} href={en ? '/en/about' : '/'}>
        <span>GymEG<small>{t(en, 'نظام إدارة الجيم', 'GYM MANAGEMENT')}</small></span>
      </Link>
      <nav className={styles.nav} aria-label={t(en, 'القائمة الرئيسية', 'Main navigation')}>
        {links.map(link => (
          <Link key={link.href} href={link.href} aria-current={current === link.href ? 'page' : undefined}>{link.label}</Link>
        ))}
        {otherHref ? (
          // lang says which language the word itself is in, so a screen reader voices "English"
          // as English on an Arabic page instead of reading it with Arabic phonetics.
          <Link className={styles.lang} href={otherHref} hrefLang={en ? 'ar' : 'en'} lang={en ? 'ar' : 'en'}>{en ? 'عربي' : 'English'}</Link>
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
        <Link href={'/terms' + (en ? '?lang=en' : '')}>{t(en, 'شروط الخدمة', 'Terms of Service')}</Link>
        <Link href={'/privacy' + (en ? '?lang=en' : '')}>{t(en, 'سياسة الخصوصية', 'Privacy Policy')}</Link>
        <span>© {new Date().getUTCFullYear()} GymEG</span>
      </div>
    </footer>
  );
}

export function PublicChrome({en, otherHref, current, children}: {en: boolean; otherHref?: string; current?: string; children: React.ReactNode}) {
  return (
    <div className={styles.page} dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>
      <PublicHeader en={en} otherHref={otherHref} current={current} />
      <div className={styles.body}>{children}</div>
      <PublicFooter en={en} />
    </div>
  );
}
