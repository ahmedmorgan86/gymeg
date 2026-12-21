import type {ReactNode} from 'react';

/* One language, never both. The document language is already decided in proxy.ts from the route,
   an explicit ?lang= and the account cookie, and arrives as x-gymeg-lang; these pages only have to
   print that language. They used to print the Arabic block and then repeat it in English under a
   dir="ltr" paragraph, so an Arabic phone read a half-translated page and an English phone opened
   on Arabic (audit 2026-12-21). */
export function callbackLang(value: string | null | undefined): 'ar' | 'en' {
  return value === 'en' ? 'en' : 'ar';
}

export default function CallbackNotice({
  lang,
  title,
  body,
  children,
}: {
  lang: 'ar' | 'en';
  title: {ar: string; en: string};
  body: {ar: string; en: string};
  children?: ReactNode;
}) {
  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} style={{fontFamily: 'sans-serif', padding: '2rem', textAlign: 'center'}}>
      <h1>{title[lang]}</h1>
      <p>{body[lang]}</p>
      {children}
    </main>
  );
}
