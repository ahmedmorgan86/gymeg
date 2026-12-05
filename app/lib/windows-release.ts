/** Version of the published Windows package that the site links to. Bump with the Windows project version. */
export const windowsSourceVersion='1.1.28';
/** Version of the previous package, used only as the fallback link. */
export const windowsPreviousVersion='1.1.27';
/** The label the site shows. It is the same value the download link serves, so the two cannot drift apart. */
export const windowsVersion=windowsSourceVersion;
const releaseRepository='ahmedmorgan86/gymeg-downloads';
export const windowsCurrent=`https://github.com/${releaseRepository}/releases/download/windows-${windowsSourceVersion}/GymEG-Windows-x64-${windowsSourceVersion}.exe`;
export const windowsPrevious=`https://github.com/${releaseRepository}/releases/download/windows-${windowsPreviousVersion}/GymEG-Windows-x64-${windowsPreviousVersion}.exe`;

export async function windowsDownload(fetcher:typeof fetch=fetch){
 try{
  const response=await fetcher(`https://api.github.com/repos/${releaseRepository}/releases/tags/windows-${windowsSourceVersion}`,{headers:{Accept:'application/vnd.github+json','User-Agent':'GymEG-download-service'},cache:'force-cache',next:{revalidate:60},signal:AbortSignal.timeout(4000)});
  if(!response.ok)return windowsPrevious;
  const release=await response.json();
  if(release.draft===false&&release.tag_name===`windows-${windowsSourceVersion}`&&Array.isArray(release.assets)&&release.assets.some((asset:{name?:unknown;state?:unknown;size?:unknown;browser_download_url?:unknown})=>asset.name===`GymEG-Windows-x64-${windowsSourceVersion}.exe`&&asset.state==='uploaded'&&typeof asset.size==='number'&&asset.size>0&&asset.browser_download_url===windowsCurrent))return windowsCurrent;
 }catch{}
 return windowsPrevious;
}
