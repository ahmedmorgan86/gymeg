import {windowsReleaseRecord as windowsRecord} from './windows-release-record.ts';

/** Version of the published Windows installer that the site links to. Bump with the Windows project version. */
export const windowsSourceVersion='1.1.37';
/** Version of the previous published package, used only as the fallback link. */
export const windowsPreviousVersion='1.1.36';
/** The label the site shows. It is the same value the download link serves, so the two cannot drift apart. */
export const windowsVersion=windowsSourceVersion;
/** Releases from 1.1.32 onwards are published to this repository's own releases, so publishing
 *  needs only the built-in workflow token and no separate personal access token. */
const releaseRepository='ahmedmorgan86/gymeg';
/** Installer asset name for a version. The installer wraps the app; the bare exe is no longer the download. */
export const windowsInstallerName=(version:string)=>`GymEG-Setup-${version}.exe`;
export const windowsCurrent=`https://github.com/${releaseRepository}/releases/download/windows-${windowsSourceVersion}/${windowsInstallerName(windowsSourceVersion)}`;
/** The URL a customer's machine actually fetches: our own origin, which streams the release asset.
 *  The GitHub URL above stays the canonical store and the record the manifest is derived from. */
export const windowsInstallerUrl=`https://gymeg.com/downloads/windows/${windowsInstallerName(windowsSourceVersion)}`;
/** The fallback link for the previous build. 1.1.31 and earlier live in the separate gymeg-downloads
 *  repository, but 1.1.32 and later are published here, so the fallback points at this repository too:
 *  pointing it at the old one made the link 404. Keep windowsPreviousVersion published here. */
export const windowsPrevious=`https://github.com/${releaseRepository}/releases/download/windows-${windowsPreviousVersion}/${windowsInstallerName(windowsPreviousVersion)}`;

export type WindowsRelease={version:string;url:string;sha256:string;size:number;publishedAt:string};

/** The state the page renders. `published` means the record on disk matches the version this
 *  repository builds; `pending` means the repository already names a newer build than the one that
 *  was published, which is the one state where the page has no number to print and must say so
 *  instead of dropping the line; `unknown` means there is no record at all.
 *
 *  Nothing here calls the network. The record is written at build time by
 *  scripts/windows-release-record.mjs from this file's own windowsSourceVersion, so a page render
 *  can never depend on api.github.com answering within four seconds - the failure that let a
 *  visitor land on the download page with no version and no size (22 December 2026). */
export type WindowsReleaseState =
  | {kind:'published'; release:WindowsRelease}
  | {kind:'pending'; version:string; published:string}
  | {kind:'unknown'};

type ReleaseRecord={version?:string;url?:string;sha256?:string;size?:number;publishedAt?:string};

export function windowsReleaseState(
  sourceVersion:string=windowsSourceVersion,
  record:ReleaseRecord=windowsRecord as ReleaseRecord,
):WindowsReleaseState{
  const version=String(record?.version??'');
  if(!version)return {kind:'unknown'};
  if(version!==sourceVersion)return {kind:'pending',version:sourceVersion,published:version};
  const size=Number(record.size??0), digest=String(record.sha256??'').toLowerCase(), publishedAt=String(record.publishedAt??'');
  if(!(size>0)||!/^[a-f0-9]{64}$/.test(digest)||!publishedAt)return {kind:'unknown'};
  return {kind:'published',release:{version,url:windowsInstallerUrl,sha256:digest,size,publishedAt}};
}

/** The sentence the page prints while a release is in flight. Kept here so the page and its test
 *  read the same words. */
export function windowsPendingLine(version:string,en:boolean):string{
  return en
    ? `Version ${version} is on its way — this page shows its size and date as soon as it is published.`
    : `الإصدار ${version} في الطريق — الصفحة هتعرض حجمه وتاريخه أول ما ينشر.`;
}

/** The published installer, or null when there is nothing published to point at. No network call:
 *  the answer comes from the record written at build time. */
export async function windowsReleaseInfo():Promise<WindowsRelease|null>{
  return publishedWindowsRelease();
}

/** The published build, asked of the release itself, with a minute of memory.
 *
 *  23 December 2026: the served version was a snapshot written into the repository at build time, so
 *  two origins could answer two different versions - one served 1.1.35 while another served 1.1.36 for
 *  the same URL, and a customer could download the old installer from one and the new one from the
 *  other. The release is the only thing that knows which build is published, so it is asked directly.
 *  A minute of cache keeps a busy download path from spending the anonymous 60-requests-an-hour
 *  budget; the record written at build time is the fallback when GitHub does not answer. */
const PUBLISHED_TTL_MS=60_000;
let publishedCache:{at:number;release:WindowsRelease|null}|null=null;

function releaseFromApi(list:Array<{tag_name?:string;published_at?:string;assets?:Array<{name?:string;size?:number;digest?:string|null}>}>):WindowsRelease|null{
  const newest=list
    .filter(r=>typeof r.tag_name==='string'&&/^windows-\d/.test(r.tag_name))
    .sort((a,b)=>Date.parse(String(b.published_at??''))-Date.parse(String(a.published_at??'')))[0];
  const asset=newest?.assets?.find(a=>String(a.name??'').endsWith('.exe'));
  if(!newest||!asset)return null;
  const version=String(newest.tag_name).replace(/^windows-/,'');
  const size=Number(asset.size??0);
  const digest=String(asset.digest??'').toLowerCase().replace(/^sha256:/,'');
  // The app verifies the SHA-256 before it installs, so a release whose digest is missing cannot be
  // announced here: a wrong or absent digest turns into a refused install on the customer's machine.
  if(!(size>0)||!/^[a-f0-9]{64}$/.test(digest))return null;
  return {version,url:`https://gymeg.com/downloads/windows/${windowsInstallerName(version)}`,sha256:digest,size,publishedAt:String(newest.published_at??'')};
}

function recordRelease():WindowsRelease|null{
  const state=windowsReleaseState();
  return state.kind==='published'?state.release:null;
}

/** The release GitHub says is published, or the record when it cannot be asked. */
export async function publishedWindowsRelease():Promise<WindowsRelease|null>{
  const now=Date.now();
  if(publishedCache&&now-publishedCache.at<PUBLISHED_TTL_MS)return publishedCache.release;
  let release:WindowsRelease|null=null;
  try{
    const headers:Record<string,string>={Accept:'application/vnd.github+json','User-Agent':'gymeg.com'};
    const token=process.env.GITHUB_RELEASES_TOKEN;
    if(token)headers.Authorization=`Bearer ${token}`;
    const answer=await fetch(`https://api.github.com/repos/${releaseRepository}/releases?per_page=30`,{
      headers,
      cache:'no-store',
      signal:AbortSignal.timeout(4000),
    });
    if(answer.ok)release=releaseFromApi(await answer.json());
  }catch{}
  if(!release)release=recordRelease();
  publishedCache={at:now,release};
  return release;
}

/** The build the installer routes serve: the published release, else this repository's own version
 *  while its release is still being published. One answer for the file name and the manifest. */
export async function servedWindowsVersion():Promise<string>{
  const release=await publishedWindowsRelease();
  if(release)return release.version;
  return windowsSourceVersion;
}

/** Test seam: forget the minute of memory. */
export function forgetPublishedWindowsRelease(){publishedCache=null;}

/** The download the site serves: the published installer, or the last known public package. */
export async function windowsDownload(){const release=await windowsReleaseInfo();return release?release.url:windowsPrevious;}

/** The build the download serves right now.
 *
 *  While this repository builds a version whose release does not exist yet - the ten minutes between
 *  a merge and the publish, and every pull request that carries the bump - the installer route used
 *  to fetch the new release's asset straight from GitHub, get a 404, and pass the 404 on to the
 *  visitor. The download card, the QR code and the desktop updater's own download all point at that
 *  route, so a 404 there is a broken download for every customer, not a cosmetic mismatch. The route
 *  serves the last published build instead, and the page keeps saying the new one is on its way.
 */
const servedState=windowsReleaseState();
export const windowsServedVersion=servedState.kind==='pending'?servedState.published:windowsSourceVersion;
export const windowsServedUrl=`https://github.com/${releaseRepository}/releases/download/windows-${windowsServedVersion}/${windowsInstallerName(windowsServedVersion)}`;
