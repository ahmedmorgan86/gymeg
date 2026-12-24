import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {siteOrigin,indexingAllowed} from './lib/seo';
import {aeoPage, aeoPages, type AeoPage} from './lib/aeo-pages';
import {Fragment} from 'react';
import {inlineParts, plainText, splitParagraphs} from './lib/aeo-tables';
import {PublicChrome} from './public-chrome';
import ContactBand from './contact-band';
import PublicMeasurement from './public-measurement';
import styles from './aeo-page.module.css';

// One answer page, rendered in whichever language the route asked for. The Arabic and English
// text live in the same record, so the two versions cannot drift apart, and the FAQPage markup
// below is built from the same questions the page prints.

// One renderer for every run of inline text on these pages: table cells, paragraphs, bullets and
// both FAQ answers. The copy in aeo-pages.ts marks bold with ** and code with backticks, and every
// one of those strings used to be printed raw, so the markers reached the reader as characters.
function Inline({text}:{text:string}) {
  return <>{inlineParts(text).map((part, at) =>
    part.code ? <code key={at}>{part.text}</code>
      : part.strong ? <strong key={at}>{part.text}</strong>
        : <Fragment key={at}>{part.text}</Fragment>)}</>;
}

export function staticParamsFor(prefix = '') {
  return aeoPages
    .filter((page) => prefix ? page.slug.startsWith(prefix + '/') : !page.slug.startsWith('/compare/'))
    .map((page) => ({slug: prefix ? page.slug.slice(prefix.length + 1) : page.slug.slice(1)}));
}

export function findPage(prefix: string, slug: string): AeoPage | null {
  return aeoPage(prefix ? prefix + '/' + slug : '/' + slug);
}

export function aeoMetadata(page: AeoPage, en: boolean): Metadata {
  const origin = siteOrigin();
  const path = (en ? '/en' : '') + page.slug;
  const other = (en ? '' : '/en') + page.slug;
  const copy = en ? page.en : page.ar;
  return {
    metadataBase: new URL(origin),
    title: copy.title,
    description: copy.description,
    // The answer pages are real content with real prices and they are linked from every page's
    // footer, so they are meant to be found. Without this line they inherited the app-wide
    // noindex in app/layout.tsx: eight pages in two languages told Google to stay away, which
    // is why Search Console showed 7 impressions in 90 days. The app paths keep their own
    // noindex through proxy.ts, so this flips these pages and nothing else.
    robots: {index: indexingAllowed(), follow: true},
    alternates: {
      canonical: origin + path,
      languages: {ar: origin + page.slug, en: origin + '/en' + page.slug, 'x-default': origin + page.slug},
    },
    openGraph: {type: 'article', siteName: 'GymEG', title: copy.title, description: copy.description, url: origin + path, locale: en ? 'en_US' : 'ar_EG', alternateLocale: [en ? 'ar_EG' : 'en_US']},
    twitter: {card: 'summary_large_image', title: copy.title, description: copy.description},
    other: {'gymeg-other-language': other},
  };
}

export default function AeoPageView({page, en}: {page: AeoPage | null; en: boolean}) {
  if (!page) notFound();
  const copy = en ? page.en : page.ar;
  const origin = siteOrigin();
  const path = (en ? '/en' : '') + page.slug;
  const graph = [
    {
      '@type': 'FAQPage',
      inLanguage: en ? 'en' : 'ar',
      mainEntity: copy.questions.map(([q, a]) => ({'@type': 'Question', name: plainText(q), acceptedAnswer: {'@type': 'Answer', text: plainText(a)}})),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {'@type': 'ListItem', position: 1, name: 'GymEG', item: origin + (en ? '/en/about' : '/')},
        {'@type': 'ListItem', position: 2, name: copy.h1, item: origin + path},
      ],
    },
  ];
  return (
    <PublicChrome en={en} otherHref={en ? page.slug : '/en' + page.slug} current={path}>
      <PublicMeasurement />
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify({'@context': 'https://schema.org', '@graph': graph})}} />
      <main>
      <article className={styles.page}>
        <h1>{copy.h1}</h1>
        <p className={styles.lead}><Inline text={copy.lead}/></p>
        {copy.body.map((block) => (
          <section key={block.h}>
            {block.h ? <h2>{block.h}</h2> : null}
            {splitParagraphs(block.paras).map((item) =>
              item.kind === 'table' ? (
                /* The wrapper scrolls sideways on a phone, so it has to be reachable from the
                   keyboard: axe reports a scrollable region that cannot be focused as serious,
                   because a keyboard or switch user cannot see the columns past the edge. */
                <div key={item.head.join('|')} className={styles.tableWrap} tabIndex={0} role="region" aria-label={item.head.join(' · ')}>
                  <table className={styles.table}>
                    <thead><tr>{item.head.map((cell, index) => <th key={index}><Inline text={cell}/></th>)}</tr></thead>
                    <tbody>
                      {item.rows.map((row, index) => (
                        <tr key={index}>{row.map((cell, at) => <td key={at}><Inline text={cell}/></td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p key={item.text}><Inline text={item.text}/></p>
              )
            )}
            {block.bullets.length ? <ul>{block.bullets.map((b) => <li key={b}><Inline text={b}/></li>)}</ul> : null}
          </section>
        ))}
        <section className={styles.faq}>
          <h2>{en ? 'Questions about this page' : 'أسئلة عن الصفحة دي'}</h2>
          {copy.questions.map(([q, a]) => (
            <details key={q}><summary><Inline text={q}/></summary><p><Inline text={a}/></p></details>
          ))}
        </section>
        <ContactBand ar="صفحة التواصل" en="Contact page" english={en} question={en ? 'Your question is not here?' : 'سؤالك مش هنا؟'} />
        <p className={styles.start}>
          <Link prefetch={false} href={en ? '/sign-in?register=1&lang=en' : '/sign-in?register=1'}>{en ? 'Start the 14-day trial' : 'ابدأ تجربة 14 يومًا'}</Link>
          <Link prefetch={false} href={en ? '/en/pricing' : '/pricing'}>{en ? 'Plans and prices' : 'الأسعار والباقات'}</Link>
        </p>
      </article>
      </main>
    </PublicChrome>
  );
}
