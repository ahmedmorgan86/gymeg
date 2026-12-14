// Server-side language for routes whose HTML is rendered in English.
// The client may still refine lang/dir after hydration; this keeps crawlers,
// no-JS visitors and the initial document consistent with the rendered text.
// Pages whose body is server-rendered in English when the query asks for it.
// /sign-in and the workspace are not listed: they set lang/dir themselves after
// hydration, so their first paint stays in the account's own language.
const queryEnglish=new Set(['/demo','/member-install','/management-install','/windows-install']);
export function publicLanguage(pathname:string,search:string):'ar'|'en'{
  if(pathname==='/en'||pathname.startsWith('/en/'))return 'en';
  const wantsEnglish=new URLSearchParams(search).get('lang')==='en';
  if(wantsEnglish&&(queryEnglish.has(pathname)||pathname==='/guides'||pathname.startsWith('/guides/')))return 'en';
  return 'ar';
}
