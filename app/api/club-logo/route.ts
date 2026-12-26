import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {BINARY_CACHE_CONTROL,binaryEtag,ifNoneMatch} from '../../lib/cached-binary';
import {withScope} from '../../lib/database';
import {codeMemberIdentity} from '../../lib/member-code-session';
import {memberSessionToken} from '../../lib/member-code';
import {context,reply} from '../../lib/server-workspace';
import {validBrandLogo} from '../../lib/branding';
import {clubLogoVersion} from '../../lib/club-logo-server';
export const dynamic='force-dynamic';

/**
 * The club logo, once, cached by its version. Public.
 *
 * The logo used to travel inside settings on every read: 118 KB of base64 on a member poll and
 * on every manager packet. Reads now carry only `settings.logoVersion` and this route serves the
 * bytes. The version is in the URL, so an unchanged logo is never downloaded twice and a changed
 * one is a new URL, which shows up at once.
 *
 * It used to answer 401 without a session, which meant the one screen a visitor always sees - the
 * member sign-in - drew no logo at all (26 December 2026). The club is now the session's when
 * there is one, and otherwise the club the request names *together with the version it already
 * held*: the version is the logo's own hash, so a request that does not already hold the club's
 * logo cannot use this to walk the clubs it does not see. A club with no logo, and a visitor that
 * names no club, both get the app mark, so nothing on the page is ever a broken image.
 */
const IMMUTABLE='public, max-age=31536000, immutable';
const MARK=join(process.cwd(),'public/icons/icon-192.png');
let mark:Uint8Array|null=null;

async function appMark():Promise<Uint8Array|null>{
  if(mark)return mark;
  try{mark=new Uint8Array(await readFile(MARK));return mark;}catch{return null;}
}

async function storedLogo(owner:string):Promise<string|null>{
  const row=await withScope(owner,async c=>((await c.query("SELECT payload::jsonb->'settings'->>'logo' AS logo FROM gymos.gym_states WHERE user_id=$1",[owner])).rows[0] as {logo:string|null}|undefined));
  return row?.logo??null;
}

function binary(request:Request,bytes:Uint8Array,cache:string):Response{
  const etag=binaryEtag(bytes);
  const headers:Record<string,string>={'Content-Type':'image/png',ETag:etag,'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
  if(ifNoneMatch(request,etag))return new Response(null,{status:304,headers});
  return new Response(new Uint8Array(bytes),{status:200,headers});
}

async function serveMark(request:Request,cache:string):Promise<Response>{
  const bytes=await appMark();
  if(!bytes)return new Response(null,{status:204,headers:{'Cache-Control':BINARY_CACHE_CONTROL}});
  return binary(request,bytes,cache);
}

export async function GET(request:Request){
  try{
    const url=new URL(request.url);
    const wanted=url.searchParams.get('v');
    const asked=url.searchParams.get('owner');
    const codeToken=memberSessionToken(request);
    const codeIdentity=codeToken?await codeMemberIdentity(request):null;
    // A member cookie that is present but no longer valid must NOT lock out the owner session.
    // It used to answer 401 here, before context() was ever consulted, so a stale `gymos_member`
    // cookie broke the club logo for a signed-in owner on every screen (15 December).
    let owner:string|null=null;
    // A request that names a club and already holds that club's logo version is answered with that
    // club, session or not (26 December 2026): a signed-in manager looking at another club, and a
    // member whose own club has no logo, both got the app mark over the logo the page had already
    // drawn. The version is the logo's own hash, so naming a club whose version you do not hold
    // still gets nothing but the mark.
    if(asked&&wanted){
      for(const candidate of asked.startsWith('tenant:')?[asked]:[asked,'tenant:'+asked]){
        const named=await storedLogo(candidate);
        if(named&&validBrandLogo(named)&&clubLogoVersion(named)===wanted){owner=candidate;break;}
      }
    }
    if(!owner)owner=codeIdentity?codeIdentity.owner_id:null;
    if(!owner){
      // A closed licence must not cost the club its logo on the sign-in screen either.
      try{const ctx=await context();owner=ctx?.owner??null;}catch{owner=null;}
    }
    if(!owner&&asked&&!wanted){
      // The brand cookie and the workspace packet name the tenant id, while gym_states is keyed by
      // the storage key, which carries a `tenant:` prefix (26 December 2026: the splash asked for
      // ?owner=<uuid> and got the app mark because the row is `tenant:<uuid>`). Both forms are
      // accepted; the version still has to match, so nothing else is reachable.
      for(const candidate of asked.startsWith('tenant:')?[asked]:[asked,'tenant:'+asked]){
        const named=await storedLogo(candidate);
        if(named&&validBrandLogo(named)&&wanted&&clubLogoVersion(named)===wanted){owner=candidate;break;}
      }
    }
    if(!owner)return serveMark(request,'public, max-age=300');
    // 26 December 2026: a signed-in session names the bare tenant id while gym_states is keyed by
    // the storage key, which carries a `tenant:` prefix, so the owner asked for its own logo and got
    // the app mark - the `?owner` branch was fixed first and this one kept the bug. Both keys are
    // tried here too, and a club with no logo still falls through to the app mark.
    const keys=owner.startsWith('tenant:')?[owner]:[owner,'tenant:'+owner];
    let stored:string|null=null;
    for(const key of keys){const found=await storedLogo(key);if(found&&validBrandLogo(found)){stored=found;break;}}
    // A club with no logo is the normal case at signup, and the browser asks for this URL from the
    // brand cookie before the packet can say otherwise. The app mark answers quietly and a logo
    // uploaded a minute later shows on the next request.
    if(!stored||!validBrandLogo(stored))return serveMark(request,'public, max-age=60');
    const bytes=Buffer.from(stored.slice('data:image/png;base64,'.length),'base64');
    // The bytes are keyed by the version in the URL, so a request that carries the current version
    // may be cached for good; one that carries none, or a version that has moved on, is corrected
    // instead of being kept.
    const cache=wanted&&wanted===clubLogoVersion(stored)?IMMUTABLE:'private, no-store';
    return binary(request,bytes,cache);
  }catch(e){
    return reply({error:'unavailable'},503);
  }
}
