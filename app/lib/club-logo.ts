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

/**
 * The URL for a logo version, or null when the club has no logo.
 *
 * `owner` names the club for a caller with no session: the sign-in screen draws the logo before
 * anyone is signed in, and the route serves it only when the version matches the club's own, so
 * naming the club is safe and it is the club that must be named rather than guessed.
 */
export function clubLogoUrl(version:string|null|undefined,owner?:string|null):string|null{
  if(!version)return null;
  return CLUB_LOGO_PATH+'?v='+encodeURIComponent(version)+(owner?'&owner='+encodeURIComponent(owner):'');
}

/**
 * The logo a screen should draw for a club: the served URL, always naming the club it belongs to.
 *
 * The packet's own URL was built without the owner, so an <img> inside a session asked for a logo
 * it could not name and got the app mark at 192px over the club's 768px logo (26 December 2026).
 * `owner` comes from the packet or the screen's tenant; a stored data URL still renders as itself.
 */
export function clubLogoSrc(settings:{logo?:unknown;logoVersion?:string|null},owner?:string|null):string|null{
  const version=settings.logoVersion??null;
  if(version)return clubLogoUrl(version,owner);
  return logoSrc(settings.logo);
}

/** Something an <img> can render, or null when there is nothing to show. */
export function logoSrc(value:unknown):string|null{
  if(typeof value!=='string'||!value)return null;
  if(value.startsWith(CLUB_LOGO_PATH+'?'))return value;
  return validBrandLogo(value)?value:null;
}
