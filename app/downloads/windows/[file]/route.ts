/**
 * The Windows installer at its versioned path: /downloads/windows/GymEG-Setup-1.1.32.exe.
 *
 * The file name is in the URL on purpose. The desktop updater names the file it saves from the last
 * segment of the manifest URL, so this is what makes a downloaded installer land as
 * GymEG-Setup-<version>.exe instead of a generic name. Any other name under this path is a 404: there
 * is exactly one installer for the version the site points at, and the GitHub release it streams from
 * is the same one the manifest's SHA-256 describes.
 */
import {CACHE_VERSIONED, installerHead, installerResponse, servedInstallerFileName} from '../../../lib/windows-installer';

export const runtime = 'nodejs';

export async function GET(request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (file !== await servedInstallerFileName()) return new Response(null, {status: 404});
  return installerResponse(request, CACHE_VERSIONED);
}

export async function HEAD(_request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (file !== await servedInstallerFileName()) return new Response(null, {status: 404});
  return installerHead(CACHE_VERSIONED);
}
