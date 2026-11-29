// Server-side language for routes whose HTML is rendered in English.
// The client may still refine lang/dir after hydration; this keeps crawlers,
// no-JS visitors and the initial document consistent with the rendered text.
export function publicLanguage(pathname:string,search:string):'ar'|'en'{
  if(pathname==='/en'||pathname.startsWith('/en/'))return 'en';
  if(pathname==='/demo'&&new URLSearchParams(search).get('lang')==='en')return 'en';
  return 'ar';
}
