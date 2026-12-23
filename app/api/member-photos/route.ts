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

// The members list asked for one photo per member: six members meant six requests, the slowest
// 6,494 ms on 23 December 2026, and the section waited on all of them. This route answers the
// same question for a list of ids in one response.
//
// It is the same answer, not a wider one: same session (context), same tenant binding
// (assertRequestTenant), same owner check, same branch filter, same resize and the same
// per-photo coalescing as /api/member-photo. An id that is missing, belongs to another club or
// sits in a branch this session cannot see is simply absent from the map - the batch never
// says which of those it was.
const MAX_IDS=60;

export async function GET(request:Request){
 try{
  const ctx=await context();
  if(!ctx)return reply({error:'auth'},401);
  assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
  const params=new URL(request.url).searchParams;
  if(ctx.license&&params.get('owner')!==ctx.tenantId)return reply({error:'notFound'},404);
  const ids=[...new Set((params.get('ids')??'').split(',').map(x=>x.trim()).filter(Boolean))];
  if(!ids.length||ids.length>MAX_IDS||ids.some(id=>id.length>250))return reply({error:'invalid'},400);

  const rows:Array<{id:string;content:string;branch:string}>=[];
  if(isFirestorePersistence()){
   const {state}=await readSpaceSlice(ctx.owner,{collections:['members'],ids});
   for(const id of ids){
    const member=state.members.find(m=>m.id===id);
    if(!member)continue;
    const content=member.photo??await sliceBackend().photo(ctx.owner,id);
    if(content)rows.push({id,content,branch:member.branch});
   }
  }else{
   const found=await withScope(ctx.owner,async client=>{
    const stored=(await client.query("SELECT p.member_id AS id,p.content,e.branch FROM gymos.gym_photos p JOIN gymos.gym_entities e ON e.owner_id=p.owner_id AND e.collection='members' AND e.entity_id=p.member_id WHERE p.owner_id=$1 AND p.member_id=ANY($2::text[])",[ctx.owner,ids])).rows;
    const seen=new Set(stored.map(row=>row.id));
    const missing=ids.filter(id=>!seen.has(id));
    if(!missing.length)return stored;
    // The legacy copy lives in the state payload; only ids with no row of their own are read here.
    const legacy=(await client.query("SELECT m->>'id' AS id,m->>'photo' AS content,m->>'branch' AS branch FROM gymos.gym_states s CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.payload::jsonb->'members','[]'::jsonb)) m WHERE s.user_id=$1 AND m->>'id'=ANY($2::text[])",[ctx.owner,missing])).rows;
    return [...stored,...legacy];
   });
   for(const row of found)if(row.content)rows.push({id:row.id,content:row.content,branch:row.branch});
  }

  const photos:Record<string,string>={};
  await Promise.all(rows.map(async row=>{
   if(ctx.branches&&!ctx.branches.includes(row.branch))return;
   const served=await coalescePhoto(ctx.owner+'|'+row.id,async()=>photoResponse(row.content,MEMBER_PHOTO_MAX,MEMBER_PHOTO_SIZE));
   if(served)photos[row.id]=`data:${served.type};base64,${Buffer.from(served.data).toString('base64')}`;
  }));
  return reply({photos});
 }catch(e){
  if(e instanceof CommercialError)return reply({error:e.code},e.status);
  return reply({error:'unavailable'},503);
 }
}
