import Link from 'next/link';

/**
 * The one way to reach us, for the public pages.
 *
 * Until 24 December 2026 every public page that wanted a contact route used the platform owner's
 * personal WhatsApp number. That number belongs to a person, not to the company: publishing it on
 * nine pages is his decision, and the answer has not been given. The company route is the support
 * inbox and the contact page, and it needs no permission because it is the company's own address.
 *
 * The WhatsApp route is kept as one switch. Setting WHATSAPP_ENABLED to true, and giving it a
 * number in WHATSAPP_NUMBER, puts the same button back on every page that renders this band.
 */
export const SUPPORT_EMAIL = 'support@gymeg.com';
export const CONTACT_PATH = '/contact';
export const WHATSAPP_ENABLED = false;
export const WHATSAPP_NUMBER = '';

// `english` is the page's language, not a second label: the band used to print the Arabic label
// `ar` on every page, so an English page showed «صفحة التواصل» (the review caught it on /en/pricing).
export default function ContactBand({ar, en, question, english = false}: {ar: string; en: string; question?: string; english?: boolean}) {
  return (
    <p className="form-note" data-contact-band>
      {question ? <>{question} </> : null}
      <a href={'mailto:' + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>
      <span aria-hidden="true"> · </span>
      <Link href={CONTACT_PATH}>{english ? en : ar}</Link>
      {WHATSAPP_ENABLED && WHATSAPP_NUMBER ? (
        <>
          <span aria-hidden="true"> · </span>
          <a href={'https://wa.me/' + WHATSAPP_NUMBER} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        </>
      ) : null}
    </p>
  );
}
