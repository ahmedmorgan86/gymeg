import {windowsReleaseInfo} from '../../../lib/windows-release';
export const runtime='nodejs';
// The desktop app's update manifest. It is derived from the published release record, so the version,
// the URL and the SHA-256 the app verifies are always the ones that were actually published.
export async function GET(){
 const release=await windowsReleaseInfo();
 if(!release)return Response.json({error:'unavailable'},{status:503,headers:{'cache-control':'no-store'}});
 return Response.json(release,{headers:{'cache-control':'public, max-age=300, s-maxage=300'}});
}
