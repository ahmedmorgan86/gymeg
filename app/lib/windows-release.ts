/** Version of the published Windows installer that the site links to. Bump with the Windows project version. */
export const windowsSourceVersion='1.1.35';
/** Version of the previous published package, used only as the fallback link. */
export const windowsPreviousVersion='1.1.34';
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

const releaseApi=`https://api.github.com/repos/${releaseRepository}/releases/tags/windows-${windowsSourceVersion}`;
const releaseHeaders={Accept:'application/vnd.github+json','User-Agent':'GymEG-download-service'};

/** Reads the published installer's version, URL, size and SHA-256 from the release record, so the app's
 *  update banner and the download page can never point at a different build than the one that exists. */
export async function windowsReleaseInfo(fetcher:typeof fetch=fetch):Promise<WindowsRelease|null>{
 try{
  const response=await fetcher(releaseApi,{headers:releaseHeaders,cache:'force-cache',next:{revalidate:60},signal:AbortSignal.timeout(4000)});
  if(!response.ok)return null;
  const release=await response.json();
  if(release.draft!==false||release.tag_name!==`windows-${windowsSourceVersion}`)return null;
  const assets:Array<{name?:unknown;state?:unknown;size?:unknown;digest?:unknown;browser_download_url?:unknown}>=Array.isArray(release.assets)?release.assets:[];
  const asset=assets.find(item=>item.name===windowsInstallerName(windowsSourceVersion)&&item.state==='uploaded'&&typeof item.size==='number'&&item.size>0&&item.browser_download_url===windowsCurrent);
  if(!asset)return null;
  const publishedAt=typeof release.published_at==='string'?release.published_at:'';
  if(!publishedAt)return null;
  const digest=String(asset.digest??'').replace(/^sha256:/,'').toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(digest))return null;
  return {version:windowsSourceVersion,url:windowsInstallerUrl,sha256:digest,size:Number(asset.size),publishedAt};
 }catch{return null;}
}

/** The download the site serves: the published installer, or the last known public package. */
export async function windowsDownload(fetcher:typeof fetch=fetch){const release=await windowsReleaseInfo(fetcher);return release?release.url:windowsPrevious;}
