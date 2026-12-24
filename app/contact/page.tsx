import type {Metadata} from 'next';
import Link from 'next/link';
import {PublicChrome} from '../public-chrome';
import {SUPPORT_EMAIL} from '../contact-band';
import {siteOrigin} from '../lib/seo';

export const metadata: Metadata = {
  title: 'تواصل معنا · Contact GymEG',
  description: 'أرسل لنا على بريد الدعم أو من صفحة التواصل — رد بشري من فريق GymEG.',
  // The contact page declared relative alternates under the ar-EG key and no x-default, so it was
  // the one public page whose pair Google could not resolve to absolute URLs (measured 24 December
  // 2026: two <link rel=alternate> tags, both relative). The other pages name absolute URLs.
  alternates: {
    canonical: siteOrigin() + '/contact',
    languages: {ar: siteOrigin() + '/contact', en: siteOrigin() + '/contact?lang=en', 'x-default': siteOrigin() + '/contact'},
  },
  robots: {index: true, follow: true},
};

/**
 * The company's own contact route. Before this page, a public page that wanted to offer "talk to us"
 * had one option: the platform owner's personal WhatsApp. This page is the address the company owns,
 * so it can be published on every page without anyone's permission and without a number that belongs
 * to a person.
 */
export default async function Contact({searchParams}: {searchParams: Promise<{lang?: string | string[]}>}) {
  const {lang} = await searchParams;
  const requested = Array.isArray(lang) ? lang[0] : lang;
  const en = requested === 'en';
  const t = (ar: string, enText: string) => (en ? enText : ar);
  return (
    <PublicChrome en={en} otherHref={en ? '/contact' : '/contact?lang=en'} current={en ? '/contact?lang=en' : '/contact'}>
      <main className="auth-shell">
        <h1>{t('تواصل معنا', 'Contact us')}</h1>
        <p>
          {t(
            'أرسل لنا على بريد الدعم وبنرد على الأسئلة عن الباقات والتجربة والترحيل من نظام تاني. الرد بييجي من حد في الفريق، مش من روبوت.',
            'Email the support inbox with questions about plans, the trial, or moving from another system. A person on the team answers, not a robot.',
          )}
        </p>
        <p>
          <a className="button primary" href={'mailto:' + SUPPORT_EMAIL}>
            {SUPPORT_EMAIL}
          </a>
        </p>
        <p className="form-note">
          {t('وقت الرد: عادة في نفس يوم العمل. الأسئلة اللي فيها بيانات حساب بترد من نفس البريد اللي بعتت منه.', 'Reply time: usually the same working day. Questions about an account are answered to the address that wrote in.')}
        </p>
        <p>
          <Link href={en ? '/' : '/?lang=en'}>{t('العودة للموقع الرئيسي', 'Back to the main site')}</Link>
        </p>
      </main>
    </PublicChrome>
  );
}
