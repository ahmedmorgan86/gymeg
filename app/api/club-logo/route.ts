import {BINARY_CACHE_CONTROL,binaryEtag,ifNoneMatch} from '../../lib/cached-binary';
import {withScope} from '../../lib/database';
import {codeMemberIdentity} from '../../lib/member-code-session';
import {memberSessionToken} from '../../lib/member-code';
import {context,reply} from '../../lib/server-workspace';
import {validBrandLogo} from '../../lib/branding';
import {CommercialError} from '../../lib/licensing';
export const dynamic='force-dynamic';

/**
 * The club logo, once, cached by its version.
 *
 * The logo used to travel inside settings on every read: 118 KB of base64 on a member poll and
 * on every manager packet. Reads now carry only `settings.logoVersion` and this route serves the
 * bytes. The version is in the URL, so an unchanged logo is never downloaded twice and a changed
 * one is a new URL, which shows up at once.
 *
 * The club comes from the session, never from the request: a member session and a manager
 * session each get their own club's logo, and no parameter can ask for another club's.
 */
const IMMUTABLE='private, max-age=31536000, immutable';
export async function GET(request:Request){
  try{
    const codeToken=memberSessionToken(request);
    const codeIdentity=codeToken?await codeMemberIdentity(request):null;
    // A member cookie that is present but no longer valid must NOT lock out the owner session.
    // It used to answer 401 here, before context() was ever consulted, so a stale `gymos_member`
    // cookie broke the club logo for a signed-in owner on every screen (15 December). The rule is
    // now the plain one: 401 only when there is no valid session of either kind.
    const signedIn=codeIdentity?codeIdentity.owner_id:null;
    const ctx=signedIn?null:await context();
    if(!signedIn&&!ctx)return reply({error:'auth'},401);
    const owner=signedIn??ctx!.owner;
    const wanted=new URL(request.url).searchParams.get('v');
    const stored=await withScope(owner,async c=>((await c.query("SELECT payload::jsonb->'settings'->>'logo' AS logo FROM gymos.gym_states WHERE user_id=$1",[owner])).rows[0] as {logo:string|null}|undefined)?.logo??null);
    // A club with no logo is the normal case at signup, and the browser asks for this URL from the
    // brand cookie before the packet can say otherwise. A 404 there put a red line in the console on
    // every screen for a club that simply has no logo yet; an empty answer says the same thing
    // quietly, and <BrandImage> draws the club's initial either way.
    if(!stored||!validBrandLogo(stored))return new Response(null,{status:204,headers:{'Cache-Control':BINARY_CACHE_CONTROL}});
    const bytes=Buffer.from(stored.slice('data:image/png;base64,'.length),'base64');
    const etag=binaryEtag(bytes);
    const headers={'Content-Type':'image/png',ETag:etag,'Cache-Control':wanted?IMMUTABLE:BINARY_CACHE_CONTROL};
    if(ifNoneMatch(request,etag))return new Response(null,{status:304,headers});
    return new Response(new Uint8Array(bytes),{status:200,headers});
  }catch(e){
    if(e instanceof CommercialError)return reply({error:e.code},e.status);
    return reply({error:'unavailable'},503);
  }
}
