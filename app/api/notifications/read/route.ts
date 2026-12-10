import {context,reply,sameOrigin} from '../../../lib/server-workspace';
import {readNotificationReads,markNotificationsRead} from '../../../lib/notification-read-store';

/** The notification read list for one branch, per signed-in staff member. */
function branchOf(ctx:{branches:string[]|null},value:unknown):string|null{
  if(typeof value!=='string'||!value||value.length>80)return null;
  if(ctx.branches&&!ctx.branches.includes(value))return null;
  return value;
}
export async function GET(request:Request){
  try{
    const ctx=await context();if(!ctx)return reply({error:'unauthorized'},401);
    const branch=branchOf(ctx,new URL(request.url).searchParams.get('branch'));if(!branch)return reply({error:'invalid'},400);
    return reply({branch,ids:await readNotificationReads(ctx.owner,ctx.user.userId,branch)});
  }catch{return reply({error:'unavailable'},503);}
}
export async function POST(request:Request){
  try{
    if(!sameOrigin(request))return reply({error:'origin'},403);
    const ctx=await context();if(!ctx)return reply({error:'unauthorized'},401);
    if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
    const raw=await request.text();if(raw.length>32768)return reply({error:'limit'},413);
    let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return reply({error:'invalid'},400);}
    const branch=branchOf(ctx,body.branch);if(!branch)return reply({error:'invalid'},400);
    const ids=Array.isArray(body.ids)?body.ids:null;if(!ids)return reply({error:'invalid'},400);
    return reply({branch,ids:await markNotificationsRead(ctx.owner,ctx.user.userId,branch,ids as string[])});
  }catch{return reply({error:'unavailable'},503);}
}
