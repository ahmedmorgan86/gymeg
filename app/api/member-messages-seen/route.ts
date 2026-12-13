import {z} from 'zod';
import {codeMemberIdentity} from '../../lib/member-code-session';
import {readSpace,reply,sameOrigin} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {CommercialError} from '../../lib/licensing';

// The member's read position, stored on the member record rather than on the device:
// a new phone inherits it, every device agrees, and a message that arrives while the
// app is closed is still waiting on the next load.
const bodySchema = z.object({at:z.string().datetime()}).strict();

export async function POST(request:Request){
 try{
  if(!sameOrigin(request))return reply({error:'origin'},403);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
  const identity=await codeMemberIdentity(request);
  if(!identity)return reply({error:'auth'},401);
  if(identity.pin_must_change)return reply({error:'pinChangeRequired'},403);
  const raw=await request.text();
  if(raw.length>1024)return reply({error:'limit'},413);
  const body=bodySchema.parse(JSON.parse(raw));
  const at=new Date(body.at).toISOString();
  // A marker in the future would hide every later message for good.
  if(Date.parse(at)>Date.now()+60_000)return reply({error:'invalid'},400);
  const current=await readSpace(identity.owner_id);
  const member=current.state.members.find(m=>m.id===identity.member_id&&m.branch===identity.branch&&!m.demo&&!m.archived);
  if(!member)return reply({error:'notLinked'},404);
  // The marker only ever moves forward: a second device reporting an older position
  // must not resurrect messages the member has already read.
  if(member.messagesSeenAt&&member.messagesSeenAt>=at)return reply({ok:true,seenAt:member.messagesSeenAt,unchanged:true});
  const next=structuredClone(current.state);
  const target=next.members.find(m=>m.id===identity.member_id&&m.branch===identity.branch);
  if(!target)return reply({error:'notLinked'},404);
  target.messagesSeenAt=at;
  if(!await persistSpace(identity.owner_id,current,next))return reply({error:'conflict'},409);
  return reply({ok:true,seenAt:at});
 }catch(error){
  if(error instanceof CommercialError)return reply({error:error.code},error.status);
  if(error instanceof z.ZodError||error instanceof SyntaxError)return reply({error:'invalid'},400);
  return reply({error:'unavailable'},503);
 }
}
