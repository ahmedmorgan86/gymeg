import type {Metadata} from 'next';
import Link from 'next/link';
import {PublicChrome} from '../public-chrome';
import {SUPPORT_EMAIL} from '../contact-band';
import {WHATSAPP_NUMBER} from '../whatsapp-contact';
import {siteOrigin} from '../lib/seo';
import styles from './contact.module.css';

export const metadata: Metadata = {
  title: 'تواصل معنا · Contact GymEG',
  description: 'أرسل لنا على بريد الدعم أو كلّمنا على واتساب — رد بشري من فريق GymEG.',
  // The contact page declared relative alternates under the ar-EG key and no x-default, so it was
  // the one public page whose pair Google could not resolve to absolute URLs (measured 24 December
  // 2026: two <link rel=alternate> tags, both relative). The other pages name absolute URLs.
  alternates: {
    canonical: siteOrigin() + '/contact',
    languages: {ar: siteOrigin() + '/contact', en: siteOrigin() + '/contact?lang=en', 'x-default': siteOrigin() + '/contact'},
  },
  robots: {index: true, follow: true},
};

/** The local form of the one stored number: 201097905455 reads 01097905455 in Egypt. Derived from
 *  WHATSAPP_NUMBER rather than typed a second time, so the page cannot drift from the footer and the
 *  sign-in screen that read the same constant. */
const localNumber = '0' + WHATSAPP_NUMBER.replace(/^20/, '');

/**
 * The company's own contact route. Before this page, a public page that wanted to offer "talk to us"
 * had one option: the platform owner's personal WhatsApp. This page is the address the company owns,
 * so it can be published on every page without anyone's permission and without a number that belongs
 * to a person.
 *
 * 25 December 2026: Ahmed asked for the page to be redesigned and reorganised ("الصفحة دي عايزة اعادة
 * تصميم و تنظيم"), approved the mockups, and asked for WhatsApp beside the email. The page used to
 * render inside main.auth-shell, the sign-in layout, which centred four blocks in a full-height box.
 */
export default async function Contact({searchParams}: {searchParams: Promise<{lang?: string | string[]}>}) {
  const {lang} = await searchParams;
  const requested = Array.isArray(lang) ? lang[0] : lang;
  const en = requested === 'en';
  const t = (ar: string, enText: string) => (en ? enText : ar);
  const whatsapp = `https://wa.me/${WHATSAPP_NUMBER}`;
  return (
    <PublicChrome en={en} otherHref={en ? '/contact' : '/contact?lang=en'} current={en ? '/contact?lang=en' : '/contact'}>
      <main className={styles.page} dir={en ? 'ltr' : 'rtl'}>
        <section className={styles.grid}>
          <div>
            <span className={styles.eyebrow}><span className={styles.dot} aria-hidden="true"/>{t('الدعم الفني', 'Support')}</span>
            <h1 className={styles.title}>{t('تواصل معنا', 'Contact us')}</h1>
            <p className={styles.lead}>
              {t(
                'أرسل لنا على بريد الدعم وبنرد على الأسئلة عن الباقات والتجربة والترحيل من نظام تاني. الرد بييجي من حد في الفريق، مش من روبوت.',
                'Email the support inbox with questions about plans, the trial, or moving from another system. A person on the team answers, not a robot.',
              )}
            </p>
            <div className={styles.actions}>
              <a className={styles.primary} href={'mailto:' + SUPPORT_EMAIL}>
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3.5 6.5 8.5 6 8.5-6"/></svg>
                <span>{t('راسلنا على البريد', 'Email us')}</span>
              </a>
              {/* Same weight as the email: both are the page's primary route (Ahmed, 25 December). */}
              <a className={styles.primary} href={whatsapp} target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="currentColor"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.85Zm4.5-6.1c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.12-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.36-1.69c-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.47c-.16 0-.43.06-.65.31-.23.25-.86.84-.86 2.06s.88 2.39 1 2.55c.12.17 1.74 2.65 4.2 3.72.59.25 1.05.4 1.4.52.59.19 1.12.16 1.55.1.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.16-.48-.29Z"/></svg>
                <span>{t('كلّمنا على واتساب', 'Message us on WhatsApp')}</span>
                <span className={styles.num}>{localNumber}</span>
              </a>
            </div>
          </div>
          <aside className={styles.side}>
            <h2 className={styles.sideTitle}>{t('وقت الرد', 'Response time')}</h2>
            <div className={styles.kv}><span>{t('في أيام العمل', 'On working days')}</span><b>{t('عادةً في نفس اليوم', 'Usually the same day')}</b></div>
            <div className={styles.kv}><span>{t('من نفس البريد', 'From the same address')}</span><b>{t('للأسئلة اللي فيها بيانات حساب', 'For account questions')}</b></div>
            <div className={styles.kv}><span>{t('الرد من', 'Answered by')}</span><b>{t('حد في الفريق، مش روبوت', 'A person, not a bot')}</b></div>
          </aside>
        </section>
        <section className={styles.cards}>
          <article className={styles.card}>
            <div className={styles.ico} aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3.5 6.5 8.5 6 8.5-6"/></svg></div>
            <h2 className={styles.cardTitle}>{t('بيانات الحساب', 'Account details')}</h2>
            <p className={styles.cardText}>{t('لو سؤالك عن حساب نادي، ابعت من نفس البريد المسجل عندنا.', 'If your question is about a club account, write from the address we have on file.')}</p>
          </article>
          <article className={styles.card}>
            <div className={styles.ico} aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/></svg></div>
            <h2 className={styles.cardTitle}>{t('الترحيل من نظام تاني', 'Moving from another system')}</h2>
            <p className={styles.cardText}>{t('قوللنا اسم النظام القديم وعدد الأعضاء، وهنوضح الخطوات.', 'Tell us the old system and the member count, and we will lay out the steps.')}</p>
          </article>
          <article className={styles.card}>
            <div className={styles.ico} aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.6 2.6 0 1 1 3.3 2.5c-.6.2-.9.8-.9 1.4v.4"/><path d="M12 17h.01"/></svg></div>
            <h2 className={styles.cardTitle}>{t('قبل ما تكلمنا', 'Before you write')}</h2>
            <p className={styles.cardText}>{t('إجابات الباقات والمميزات موجودة جاهزة، وبتوفر يوم مراسلة.', 'Pricing and feature answers are ready, and they save a day of back and forth.')}</p>
            <Link className={styles.more} href={en ? '/en/faq' : '/faq'}>{t('افتح الأسئلة الشائعة ←', 'Open the FAQ →')}</Link>
          </article>
        </section>
        <section className={styles.strip}>
          <h2 className={styles.stripTitle}>{t('عشان نلاقي حسابك بسرعة', 'So we can find your account fast')}</h2>
          <div className={styles.steps}>
            <div className={styles.step}><span className={styles.stepNum}>1</span><div><b className={styles.stepB}>{t('اسم النادي', 'Club name')}</b><p className={styles.stepP}>{t('زي ما هو مسجل عندنا.', 'As it is registered with us.')}</p></div></div>
            <div className={styles.step}><span className={styles.stepNum}>2</span><div><b className={styles.stepB}>{t('رقم الموبايل المسجل', 'Registered mobile')}</b><p className={styles.stepP}>{t('الرقم اللي بيدخل بيه الفريق.', 'The number the team signs in with.')}</p></div></div>
            <div className={styles.step}><span className={styles.stepNum}>3</span><div><b className={styles.stepB}>{t('إيه اللي حصل', 'What happened')}</b><p className={styles.stepP}>{t('خطوة بخطوة، وصورة للشاشة لو فيها رسالة.', 'Step by step, and a screenshot if it shows a message.')}</p></div></div>
          </div>
        </section>
      </main>
    </PublicChrome>
  );
}
