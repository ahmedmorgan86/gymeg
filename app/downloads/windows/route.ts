/**
 * The installer at the bare path, kept as an alias.
 *
 * The manifest now points at the versioned path (../[file]/route.ts) so a customer's saved file is
 * GymEG-Setup-<version>.exe rather than the generic name the desktop updater falls back to when the
 * URL has no file name in it. This path is still served exactly as it was, because anything already
 * in the wild that asks for it - the download card, a bookmark, an older manifest - must keep
 * working.
 */
import {installerHead, installerResponse} from '../../lib/windows-installer';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return installerResponse(request);
}

export async function HEAD() {
  return installerHead();
}
