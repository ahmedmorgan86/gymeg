'use client';

import Link from 'next/link';
import Image from 'next/image';
import {ArrowLeft, ArrowRight, BadgeCheck, Check, Dumbbell, Moon, ShieldCheck, Sun} from 'lucide-react';
import {usePublicTheme} from '../use-public-theme';
import PublicThemeSync from '../public-theme-sync';
import {TRIAL_DAYS} from '../lib/licensing';
import {SUPPORT_EMAIL} from '../contact-band';
import styles from './paths.module.css';

// The owner's design kit v2 draws /sign-in as a chooser, not a form: three ways in, the third
// bordered and glowing, the 01-02-03 strip under it, and only then the form itself. This is that
// first step. The forms underneath are untouched - "manager or staff" and "new club" open the
// same Login component the page has always rendered, and the member path goes to the members app.
export default function SignInPaths({lang}: {lang: 'ar' | 'en'}) {
  const [theme, setTheme] = usePublicTheme();
  const en = lang === 'en';
  const t = (ar: string, english: string) => (en ? english : ar);
  const suffix = en ? '&lang=en' : '';
  const Back = en ? ArrowLeft : ArrowRight;

  const paths = [
    {
      key: 'member',
      chip: t('عضو في النادي', 'Club member'),
      icon: <Dumbbell size={18}/>,
      title: t('عضو في النادي', 'Club member'),
      lead: t('ادخل برقم هاتفك ورمز الدخول الذي حصلت عليه من النادي.', 'Sign in with your phone number and the code your club gave you.'),
      points: [
        t('متابعة اشتراكك وحضورك', 'Your membership and attendance'),
        t('حجز الحصص والتمارين', 'Class and workout bookings'),
        t('تتبع قياساتك وجدولك', 'Your measurements and schedule'),
      ],
      href: en ? '/member?lang=en' : '/member',
      cta: t('دخول العضو', 'Member sign-in'),
      featured: false,
    },
    {
      key: 'staff',
      chip: t('مالك أو مدير أو موظف مسجل', 'Owner, manager or staff'),
      icon: <ShieldCheck size={18}/>,
      title: t('مالك أو مدير أو موظف مسجل', 'Owner, manager or staff'),
      lead: t('سجّل الدخول وافتح ناديك، والموظف الجديد ينضم بكود دعوة.', 'Sign in and open your club; a new staff member joins with an invite code.'),
      points: [
        t('دخول سريع للوحة التحكم', 'Straight into the dashboard'),
        t('إدارة الورديات والمالية', 'Shifts and the cash book'),
        t('صلاحيات مخصصة لكل دور', 'Permissions for each role'),
      ],
      href: `/sign-in?path=staff${suffix}`,
      cta: t('تسجيل الدخول', 'Sign in'),
      featured: false,
    },
    {
      key: 'new',
      chip: t('طالب نادي جديد', 'New club'),
      icon: <BadgeCheck size={18}/>,
      title: t('طالب نادي جديد', 'New club'),
      lead: t('أنشئ حسابك، أكّد بريدك، ثم أدخل اسم النادي في النظام.', 'Create your account, confirm your email, then add your club.'),
      points: [
        t(`إدارة مجانية لمدة ${TRIAL_DAYS} يوم`, `Free for ${TRIAL_DAYS} days`),
        t('إنشاء الفروع والموظفين', 'Branches and staff'),
        t('ربط الاشتراكات وبوابات الدخول', 'Memberships and entry gates'),
      ],
      href: `/sign-in?register=1${suffix}`,
      cta: t('إنشاء حساب', 'Create account'),
      featured: true,
    },
  ];

  const steps = [
    t('أنشئ حساب المالك', 'Create the owner account'),
    t('أكّد بريدك الإلكتروني', 'Confirm your email'),
    t('أدخل اسم النادي', 'Enter your club name'),
  ];

  return (
    <main className={styles.shell} data-color-mode={theme} dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>
      <PublicThemeSync/>
      <header className={styles.bar}>
        <Link className={styles.back} href={en ? '/en/about' : '/'}>
          <Back size={16}/>
          {t('العودة للرئيسية', 'Back to home')}
        </Link>
        <span className={styles.context}>{t('إدارة الجيمات والنوادي', 'Gym management')}</span>
        {/* The chooser carried no way to change the palette or the language, so a visitor who
            landed here had neither - and nothing to store. Both live in the bar now, and the
            choice is the one usePublicTheme already persists (localStorage and the cookie the
            server reads), so it follows the reader to the next page. */}
        <button
          type="button"
          className={styles.quiet}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? t('الوضع النهاري', 'Light mode') : t('الوضع الليلي', 'Dark mode')}
        >
          {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
        </button>
        <Link className={styles.brand} href={en ? '/en/about' : '/'} aria-label="GymEG">
          <span className={styles.brandTile} aria-hidden="true">
            <Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={24} height={24} alt=""/>
          </span>
          <b>GymEG</b>
        </Link>
      </header>

      <section className={styles.intro}>
        <h1>{t('اختر طريقك للدخول', 'Choose your way in')}</h1>
        <p>{t('يمكنك بدء الاستخدام من المتصفح أو تحميل التطبيق اختياريًا.', 'Start in the browser, or install the app if you prefer.')}</p>
      </section>

      <div className={styles.paths}>
        {paths.map((path) => (
          <article key={path.key} className={styles.card} data-featured={path.featured || undefined}>
            <span className={styles.chip}>{path.icon}{path.chip}</span>
            <h2>{path.title}</h2>
            <p className={styles.lead}>{path.lead}</p>
            <ul className={styles.points}>
              {path.points.map((point) => (
                <li key={point}><Check size={16}/>{point}</li>
              ))}
            </ul>
            <Link className={path.featured ? styles.primary : styles.ghost} href={path.href}>
              {path.featured ? <Back size={16}/> : null}
              {path.cta}
            </Link>
          </article>
        ))}
      </div>

      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step}>
            <span className={styles.stepNumber}>{`0${index + 1}`}</span>
            {step}
          </li>
        ))}
      </ol>

      <p className={styles.note}>
        {t('تطبيق GymEG لإدارة الجيمات والنوادي الرياضية', 'GymEG — gym and club management')}
        <span aria-hidden="true"> • </span>
        {t('بحاجة لمساعدة؟ ', 'Need help? ')}
        <a href="https://wa.me/201097905455" target="_blank" rel="noopener noreferrer">{t('تواصل مع الدعم الفني', 'Talk to support')}</a>
        {/* 24 December 2026: the chooser is the first screen of /sign-in and it offered one route
            to a person - the owner's personal WhatsApp. The company's own address and the contact
            page sit beside it now, so a visitor with a question does not need anyone's phone
            number. The WhatsApp link stays: removing it is the owner's decision. */}
        <span aria-hidden="true"> • </span>
        <Link prefetch={false} href={'/contact' + (en ? '?lang=en' : '')}>{t('صفحة التواصل', 'Contact page')}</Link>
        <span aria-hidden="true"> • </span>
        <a href={'mailto:' + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>
      </p>
    </main>
  );
}
