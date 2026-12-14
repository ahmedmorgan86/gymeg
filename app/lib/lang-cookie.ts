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
