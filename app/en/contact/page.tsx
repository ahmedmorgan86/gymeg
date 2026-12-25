import type {Metadata} from 'next';
import {siteOrigin} from '../../lib/seo';
import ContactView from '../../contact/contact-view';

// 25 December 2026: /contact answered at its Arabic path and at ?lang=en, and /en/contact was a 404 -
// the one English path the site did not have, while /en/faq, /en/about and /en/pricing all exist. It
// renders the same view the Arabic route renders, so the two paths cannot drift.
export const metadata: Metadata = {
  title: 'Contact GymEG · تواصل معنا',
  description: 'Email the support inbox or message us on WhatsApp — a person on the team answers, not a robot.',
  alternates: {
    canonical: siteOrigin() + '/en/contact',
    languages: {ar: siteOrigin() + '/contact', en: siteOrigin() + '/en/contact', 'x-default': siteOrigin() + '/contact'},
  },
  robots: {index: true, follow: true},
};

export default function Page() {
  return <ContactView en/>;
}
