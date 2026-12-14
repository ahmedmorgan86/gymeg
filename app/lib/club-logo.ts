import {validBrandLogo} from './branding.ts';

/**
 * The club logo is a 118 KB base64 PNG inside settings, and settings travels with every read:
 * it was 91% of a member poll and 37% of the manager packet. The bytes now live behind their
 * own URL, the packet carries only a version, and the image is downloaded once and cached.
 *
 * `logoSrc` is what a screen renders: the served URL the packet hands it, or a stored data URL
 * for the paths that still read the raw club state (reports, exports, the branding icon).
 */
export const CLUB_LOGO_PATH='/api/club-logo';

/** The URL for a logo version, or null when the club has no logo. */
export function clubLogoUrl(version:string|null|undefined):string|null{
  return version?CLUB_LOGO_PATH+'?v='+encodeURIComponent(version):null;
}

/** Something an <img> can render, or null when there is nothing to show. */
export function logoSrc(value:unknown):string|null{
  if(typeof value!=='string'||!value)return null;
  if(value.startsWith(CLUB_LOGO_PATH+'?v='))return value;
  return validBrandLogo(value)?value:null;
}
