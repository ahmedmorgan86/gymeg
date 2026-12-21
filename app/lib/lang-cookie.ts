// The account's language lives in localStorage, which the server cannot read, so the
// first paint used to be Arabic for an English account until hydration corrected it.
// Mirroring the same choice into a first-party cookie lets proxy.ts answer the
// document language before any HTML is sent.
export const LANG_COOKIE = 'gymos_lang';
export type Lang = 'ar' | 'en';
export function isLang(value: unknown): value is Lang {
  return value === 'ar' || value === 'en';
}
export function langCookie(lang: Lang) {
  return `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

/** Which language a page should speak: an explicit ?lang= wins, then the stored cookie, then
 *  Arabic. The server can read the cookie and cannot read localStorage, which is exactly why the
 *  cookie is mirrored there - a metadata title and the page body must never disagree. */
export function resolveLang(explicit: unknown, stored: unknown): Lang {
  if (isLang(explicit)) return explicit;
  if (isLang(stored)) return stored;
  return 'ar';
}
