import {cachedBinary} from '../../lib/cached-binary';
import {coalescePhoto} from '../../lib/photo-coalesce';
import {photoResponse} from '../../lib/photo-data-url';
import {MEMBER_PHOTO_MAX,MEMBER_PHOTO_SIZE} from '../../lib/member-photo-input';
import {withScope} from '../../lib/database';
import {context,reply,readSpaceSlice} from '../../lib/server-workspace';
import {sliceBackend} from '../../lib/workspace-reads';
import {isFirestorePersistence} from '../../lib/firestore-db';
import {assertRequestTenant} from '../../lib/request-tenant';
import {CommercialError} from '../../lib/licensing';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{const ctx=await context();if(!ctx)return reply({error:'auth'},401);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));if(ctx.license&&new URL(request.url).searchParams.get('owner')!==ctx.tenantId)return reply({error:'notFound'},404);const id=new URL(request.url).searchParams.get('id');if(!id||id.length>250)return reply({error:'invalid'},400);let photo:{content:string;branch:string}|undefined;if(isFirestorePersistence()){const {state}=await readSpaceSlice(ctx.owner,{collections:['members'],ids:[id]});const member=state.members.find(m=>m.id===id);const content=member?(member.photo??await sliceBackend().photo(ctx.owner,id)):null;if(member&&content)photo={content,branch:member.branch};}else{photo=await withScope(ctx.owner,async client=>{const found=(await client.query("SELECT p.content,e.branch FROM gymos.gym_photos p JOIN gymos.gym_entities e ON e.owner_id=p.owner_id AND e.collection='members' AND e.entity_id=p.member_id WHERE p.owner_id=$1 AND p.member_id=$2",[ctx.owner,id])).rows[0];if(found)return found;return (await client.query("SELECT m->>'photo' AS content,m->>'branch' AS branch FROM gymos.gym_states s CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.payload::jsonb->'members','[]'::jsonb)) m WHERE s.user_id=$1 AND m->>'id'=$2 LIMIT 1",[ctx.owner,id])).rows[0];});}
// A missing row, another club's member, or a branch this session cannot see is the same answer:
// 404, so the route never tells a caller that an id exists somewhere else.
if(!photo?.content||(ctx.branches&&!ctx.branches.includes(photo.branch)))return reply({error:'notFound'},404);
const served=await coalescePhoto(ctx.owner+'|'+id,async()=>photoResponse(photo.content,MEMBER_PHOTO_MAX,MEMBER_PHOTO_SIZE));
if(!served)return reply({error:'invalid'},400);
return cachedBinary(request,served.data,served.type);
}catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);return reply({error:'unavailable'},503);}}
