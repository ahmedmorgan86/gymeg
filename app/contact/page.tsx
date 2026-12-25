import type {Metadata} from 'next';
import {PublicChrome} from '../public-chrome';
import {siteOrigin} from '../lib/seo';
import ContactView from './contact-view';

export const metadata: Metadata = {
  title: 'تواصل معنا · Contact GymEG',
  description: 'أرسل لنا على بريد الدعم أو كلّمنا على واتساب — رد بشري من فريق GymEG.',
  // The contact page declared relative alternates under the ar-EG key and no x-default, so it was
  // the one public page whose pair Google could not resolve to absolute URLs (measured 24 December
  // 2026: two <link rel=alternate> tags, both relative). The other pages name absolute URLs.
  alternates: {
    canonical: siteOrigin() + '/contact',
    languages: {ar: siteOrigin() + '/contact', en: siteOrigin() + '/en/contact', 'x-default': siteOrigin() + '/contact'},
  },
  robots: {index: true, follow: true},
};

export default async function Contact({searchParams}: {searchParams: Promise<{lang?: string | string[]}>}) {
  const {lang} = await searchParams;
  const requested = Array.isArray(lang) ? lang[0] : lang;
  return <ContactView en={requested === 'en'}/>;
}
