'use client';
import {useEffect} from 'react';

// The root layout ships the Arabic document attributes. A page that answers in English from a
// query parameter (/terms?lang=en, /privacy?lang=en) sets the document language and direction to
// match, so the page opens in the language it is actually showing.
export default function HtmlLang({lang, dir}: {lang: 'ar' | 'en'; dir: 'ltr' | 'rtl'}) {
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);
  return null;
}
