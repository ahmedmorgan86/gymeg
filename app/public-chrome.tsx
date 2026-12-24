import Link from 'next/link';
import SiteBadge from './site-badge';
import PublicThemeSync from './public-theme-sync';
import styles from './public-chrome.module.css';
import {WHATSAPP_NUMBER} from './whatsapp-contact';
import {SUPPORT_EMAIL} from './contact-band';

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
      <Link prefetch={false} className={styles.brand} href={en ? '/en/about' : '/'}>
        <span>GymEG<small>{t(en, 'نظام إدارة الجيم', 'GYM MANAGEMENT')}</small></span>
      </Link>
      <nav className={styles.nav} aria-label={t(en, 'القائمة الرئيسية', 'Main navigation')}>
        {links.map(link => (
          <Link prefetch={false} key={link.href} href={link.href} aria-current={current === link.href ? 'page' : undefined}>{link.label}</Link>
        ))}
        {otherHref ? (
          // lang says which language the word itself is in, so a screen reader voices "English"
          // as English on an Arabic page instead of reading it with Arabic phonetics.
          <Link prefetch={false} className={styles.lang} href={otherHref} hrefLang={en ? 'ar' : 'en'} lang={en ? 'ar' : 'en'}>{en ? 'عربي' : 'English'}</Link>
        ) : null}
      </nav>
    </header>
  );
}

// compact is for the auth pages. Ahmed's rule: a sign-in page does not scroll, and the full footer
// put 480px under a card that used to sit on one screen (23 December 2026: 1194-1337px of scroll on a
// 1280x800 desktop, 1578-1681px on a 390x844 phone). The bar alone is the 46px the page had before.
export function PublicFooter({en, compact = false}: {en: boolean; compact?: boolean}) {
  if (compact) {
    return (
      <footer className={styles.footer} data-compact="true">
        <div className={styles.footerBar}>
          <span>© {new Date().getUTCFullYear()} GymEG · {t(en, 'جميع الحقوق محفوظة', 'All rights reserved.')}</span>
          {/* 24 December 2026: the sign-in screen is one of the pages a visitor reaches with a
              question and no way to ask it, so the bar carries the company's own address and the
              contact page, the same two the full footer carries. The owner's personal WhatsApp
              stays where it is; this adds the official route beside it, it does not replace it. */}
          <span className={styles.footerBarLinks}>
            <Link prefetch={false} href={'/contact' + (en ? '?lang=en' : '')}>{t(en, 'تواصل', 'Contact')}</Link>
            <span aria-hidden="true">·</span>
            <a className={styles.footerEmail} href={'mailto:' + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>
            <span aria-hidden="true">·</span>
            <Link prefetch={false} href={'/terms' + (en ? '?lang=en' : '')}>{t(en, 'شروط الخدمة', 'Terms')}</Link>
            <span aria-hidden="true">·</span>
            <Link prefetch={false} href={'/privacy' + (en ? '?lang=en' : '')}>{t(en, 'الخصوصية', 'Privacy')}</Link>
          </span>
        </div>
      </footer>
    );
  }
  return (
    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        <div className={styles.footerBrand}>
          <strong>GymEG</strong>
          <p>{t(en, 'برنامج إدارة الجيم والنوادي الرياضية — عضويات وحضور وتحصيل في نظام واحد، وواتساب تلقائي في ⁦Standard + Pro⁩.', 'Gym and fitness club management — memberships, attendance and collections in one system, with automated WhatsApp in Standard and Pro.')}</p>
          <Link prefetch={false} className={styles.footerCta} href={en ? '/sign-in?register=1&lang=en' : '/sign-in?register=1'}>
            {t(en, 'ابدأ 14 يوم مجانًا', 'Start 14 days free')}
            <small>{t(en, 'من غير كارت — إلغاء في أي وقت', 'No card — cancel anytime')}</small>
          </Link>
          <SiteBadge />
        </div>
        <nav className={styles.footerCols} aria-label={t(en, 'روابط الموقع', 'Site links')}>
          <div><h3>{t(en, 'المنتج', 'Product')}</h3>
            <Link prefetch={false} href={en ? '/en/features' : '/features'}>{t(en, 'المميزات', 'Features')}</Link>
            <Link prefetch={false} href={en ? '/en/pricing' : '/pricing'}>{t(en, 'الباقات', 'Pricing')}</Link>
            <Link prefetch={false} href={en ? '/en/downloads' : '/downloads'}>{t(en, 'تحميل التطبيقات', 'Downloads')}</Link>
            <Link prefetch={false} href={en ? '/en/faq' : '/faq'}>{t(en, 'الأسئلة الشائعة', 'FAQ')}</Link>
          </div>
          <div><h3>{t(en, 'الدخول', 'Sign in')}</h3>
            <Link prefetch={false} href={en ? '/sign-in?lang=en' : '/sign-in'}>{t(en, 'إدارة النادي', 'Club management')}</Link>
            <Link prefetch={false} href="/member">{t(en, 'دخول العضو', 'Member sign-in')}</Link>
            <Link prefetch={false} href={en ? '/sign-in?register=1&lang=en' : '/sign-in?register=1'}>{t(en, 'ابدأ التجربة المجانية', 'Start the free trial')}</Link>
          </div>
          <div><h3>{t(en, 'تواصل', 'Contact')}</h3>
            {/* 24 December 2026: every public page carries the route the company owns. The support
                inbox and the contact page come first, because they are the address that answers on
                the record; WhatsApp and Facebook stay below them, unchanged. */}
            <a className={styles.footerEmail} href={'mailto:' + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>
            <Link prefetch={false} href={'/contact' + (en ? '?lang=en' : '')}>{t(en, 'صفحة التواصل', 'Contact page')}</Link>
            <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer">{t(en, 'واتساب', 'WhatsApp')}</a>
            <a href="https://www.facebook.com/1456163137578933" target="_blank" rel="noopener noreferrer">{t(en, 'فيسبوك', 'Facebook')}</a>
          </div>
          <div><h3>{t(en, 'قانوني', 'Legal')}</h3>
            <Link prefetch={false} href={'/terms' + (en ? '?lang=en' : '')}>{t(en, 'شروط الخدمة', 'Terms of Service')}</Link>
            <Link prefetch={false} href={'/privacy' + (en ? '?lang=en' : '')}>{t(en, 'سياسة الخصوصية', 'Privacy Policy')}</Link>
          </div>
        </nav>
      </div>
      <div className={styles.footerBar}>
        <span>© {new Date().getUTCFullYear()} GymEG · {t(en, 'جميع الحقوق محفوظة', 'All rights reserved.')}</span>
        <span>{t(en, 'صنع لأندية مصر', 'Made for clubs in Egypt')}</span>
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
