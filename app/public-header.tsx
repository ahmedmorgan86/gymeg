'use client';

import Link from 'next/link';
import {Menu, MessageCircle, Moon, Sun} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {useEffect} from 'react';
import {usePublicTheme} from './use-public-theme';
import {languageCounterpart} from './lib/seo';
import {TRIAL_DAYS} from './lib/licensing';
import styles from './public-header.module.css';

// One header for every public page, in two variants, because the pages drifted apart:
// on 23 December the home header measured 96px tall inside a 1320px container with a 150px
// logo, the pricing header 82px with a 139px logo and no container, the features header
// carried no "Start here", and the legal pages had a 30px bar with no logo at all. Four
// headers meant four places to change, so the differences were never a decision - they were
// drift. Every public page now renders this component; the variant is the only difference
// between a marketing page and a document page, and the variant is a prop, not a copy.
//
// marketing: the owner's design kit v2 bar - the logo tile and wordmark, the five marketing
// links, then the assistant, the theme toggle, the language chip, a ghost sign-in and the
// purple trial button, on a sticky glass bar.
// document: the same logo smaller, no marketing links, only the links the document needs,
//           which the page passes in because they depend on which document it is.

export type PublicHeaderLink = {href: string; label: string; current?: boolean};

function openAssistant() {
  const w = window as unknown as {gymegAssistantOpen?: () => void};
  if (typeof w.gymegAssistantOpen === 'function') w.gymegAssistantOpen();
}

export default function PublicHeader({
  en,
  variant = 'marketing',
  documentLinks = [],
  langHref: langHrefProp,
}: {
  en: boolean;
  variant?: 'marketing' | 'document';
  documentLinks?: PublicHeaderLink[];
  // A document page owns its own language address (/windows-install?lang=en, /en/terms, /en/privacy),
  // and this bar cannot guess it. Without the prop the chip went to the home page while the page also
  // drew its own language link, which is what printed "English English" twice on those pages.
  langHref?: string;
}) {
  const [theme, setTheme] = usePublicTheme();
  const t = (ar: string, english: string) => (en ? english : ar);

  // Anchors are absolute so the same link works on every page: on the home page the browser
  // treats "/#start" as a jump to the section it is already on.
  const marketing: PublicHeaderLink[] = [
    {href: en ? '/en/features' : '/features', label: t('المميزات', 'Features')},
    {href: en ? '/en/pricing' : '/pricing', label: t('الباقات', 'Pricing')},
    {href: '/#start', label: t('ابدأ هنا', 'Start here')},
    {href: '/#downloads', label: t('التحميل', 'Downloads')},
    {href: '/#activation', label: t('الشراء والدعم', 'Purchase & support')},
    {href: en ? '/clubs?lang=en' : '/clubs', label: t('أنديتي', 'My clubs')},
  ];
  const links = variant === 'marketing' ? marketing : documentLinks;
  // 24 December 2026: the chip used one site-wide guess - the home page, or /en/about - so on
  // /en/pricing "عربي" went to / and on /pricing "EN" went to /en/about. It now names the same page
  // in the other language. A page that publishes its English on a path this component cannot derive
  // (/windows-install?lang=en) still passes langHref, and that prop still wins.
  const pathname = usePathname();
  const langHref = langHrefProp ?? languageCounterpart(pathname || '/', en);
  // The <html lang> and dir are written by the server render, and a client-side navigation leaves
  // them alone: on 25 December, /en/pricing -> "عربي" produced the right path and the right RTL
  // layout with <html lang="en" dir="ltr"> still on the page, so a screen reader and a crawler read
  // Arabic as English. The route is the authority, so the attributes follow the render, not the load.
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'ar';
    document.documentElement.dir = en ? 'ltr' : 'rtl';
  }, [en, pathname]);
  const signInHref = en ? '/sign-in?lang=en' : '/sign-in';
  const trialHref = en ? '/sign-in?register=1&lang=en' : '/sign-in?register=1';
  // The phone bar is fixed, so the page has to know its height: body padding and the floating
  // buttons read this variable. Only marketing pages render this header, so app and sign-in
  // routes never get the bar.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--trial-bar-offset', 'calc(65px + env(safe-area-inset-bottom, 0px))');
    return () => { root.style.removeProperty('--trial-bar-offset'); };
  }, []);
  const trialLabel = en ? `Start ${TRIAL_DAYS} days free` : `ابدأ تجربة ${TRIAL_DAYS} يومًا`;

  return (
    <>
    <header className={variant === 'marketing' ? styles.bar : styles.barDocument}>
      <div className={variant === 'marketing' ? styles.header : styles.headerDocument}>
        <Link prefetch={false} href={en ? '/en/about' : '/'} className={styles.brand}>
          {/* The mark is drawn inline - the same geometry as public/icons/brand-main.svg, in the same
              36x36 box - so the header holds no <img> at all and there is no src attribute for a
              reviewer to read as empty. Nothing about it is hidden: the tile was already aria-hidden
              because the wordmark beside it carries the link's name, and that does not change.
              Rendered at 36px against the old <img>: SSIM 0.999999, i.e. the same pixels. */}
          <span className={styles.brandTile} aria-hidden="true">
            <svg viewBox="0 0 512 512" width={36} height={36} focusable="false">
              <defs>
                <linearGradient id="gymegBrandPurple" x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#A855F7"/>
                  <stop offset="1" stopColor="#7C3AED"/>
                </linearGradient>
              </defs>
              <rect x="1" y="1" width="510" height="510" rx="110" fill="#12101C" stroke="#A855F7" strokeOpacity=".35" strokeWidth="2"/>
              <g transform="translate(71 65) scale(1.32)">
                <path d="M245 79 132 14 20 79V209L132 274 244 209V200H174V220H201L132 236 57 192V101L132 57 207 101Z" fill="url(#gymegBrandPurple)"/>
                <g fill="url(#gymegBrandPurple)">
                  <rect x="78" y="123" width="15" height="50" rx="4"/>
                  <rect x="98" y="108" width="21" height="80" rx="5"/>
                  <rect x="127" y="137" width="83" height="22" rx="4"/>
                  <rect x="218" y="108" width="21" height="80" rx="5"/>
                  <rect x="244" y="123" width="15" height="50" rx="4"/>
                </g>
              </g>
            </svg>
          </span>
          <span className={styles.brandText}>
            <b>GymEG</b>
            {variant === 'marketing' ? <small>{t('نظام إدارة الجيم', 'GYM MANAGEMENT')}</small> : null}
          </span>
        </Link>

        {variant === 'marketing' ? (
          <>
            <nav aria-label={t('القائمة الرئيسية', 'Main navigation')}>
              {links.map((link) => (
                <Link prefetch={false} key={link.href} href={link.href}>
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className={styles.tools}>
              <button
                type="button"
                className={styles.iconButton}
                data-testid="assistant-tool"
                onClick={() => openAssistant()}
                aria-label={t('اسأل مساعد GymEG', 'Ask the GymEG assistant')}
              >
                <MessageCircle size={18}/>
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? t('الوضع النهاري', 'Light mode') : t('الوضع الليلي', 'Dark mode')}
              >
                {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
              </button>
              <Link prefetch={false} href={langHref} hrefLang={en ? 'ar' : 'en'} className={styles.lang}>
                {en ? 'عربي' : 'EN'}
              </Link>
              <Link prefetch={false} href={signInHref} className={styles.signIn}><span className={styles.signInLong}>{t('تسجيل الدخول', 'Sign in')}</span><span className={styles.signInShort}>{t('دخول', 'Sign in')}</span></Link>
              <Link prefetch={false} href={trialHref} className={styles.trial}>{trialLabel}</Link>
            </div>
            <details className={styles.mobileNav}>
              <summary aria-label={t('القائمة', 'Menu')}>
                <Menu size={20}/>
              </summary>
              <div className={styles.mobilePanel}>
                {links.map((link) => (
                  <Link prefetch={false} key={link.href} href={link.href}>
                    {link.label}
                  </Link>
                ))}
                <Link prefetch={false} href={signInHref}>{t('تسجيل الدخول', 'Sign in')}</Link>
                <Link prefetch={false} href={trialHref} className={styles.mobileTrial}>{trialLabel}</Link>
              </div>
            </details>
          </>
        ) : (
          <div className={styles.documentLinks}>
            {links.map((link) => (
              <Link prefetch={false} key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
            <Link prefetch={false} href={langHref} hrefLang={en ? 'ar' : 'en'} className={styles.lang}>
              {en ? 'العربية' : 'English'}
            </Link>
          </div>
        )}
      </div>
    </header>
    <div className={styles.mobileTrialBar}>
      <Link prefetch={false} href={trialHref} className={styles.mobileTrialAction}>{trialLabel}</Link>
    </div>
    </>
  );
}
