// A photo or a logo is only painted when it can actually load. When the address is
// empty, malformed, or dead, the slot shows what the caller chose as a fallback (an
// initial, or the GymEG mark) instead of the browser's broken-image glyph.
//
// A same-origin path is how the server hands out a stored photo (/api/member-photo?...&v=...)
// and the demo portraits (/demo-members/...). It is not an absolute URL, so the earlier rule
// refused it and every member avatar fell back to its initial even though the photo loaded.
// A leading single slash cannot leave the origin: //host and /\host are both refused.
const USABLE = /^(data:image\/(jpeg|png|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+|\/(?!\/)[^\s"'<>\\]{1,600}|https:\/\/[^\s"'<>]{1,600})$/;

export function usableImage(src: string | null | undefined): string | null {
  return typeof src === 'string' && USABLE.test(src.trim()) ? src.trim() : null;
}
