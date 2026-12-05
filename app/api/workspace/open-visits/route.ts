import {sliceBackend} from '../../../lib/workspace-reads';
import {isEntityLayout} from '../../../lib/member-history';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {ReadBudgetError} from '../../../lib/bounded-read';
import {CommercialError} from '../../../lib/licensing';
import {context,readSpaceMeta,reply} from '../../../lib/server-workspace';
import {withScope} from '../../../lib/database';
import {packetQueries} from '../../../lib/workspace-packet';
import {readOpenVisits} from '../../../lib/open-visits-page';
import {coachReadableMembers} from '../../../lib/coach-scope';
import type {Scope} from '../../../lib/member-console-source';
export const dynamic='force-dynamic';
/** Default-off (GYMOS_OPEN_VISITS=1). ?branch= : the open visits of the branch (at most one per member). Same role and branch scope as the packet (needs visits and members). */
export async function GET(request:Request){try{
 if(process.env.GYMOS_OPEN_VISITS!=='1')return reply({error:'notFound'},404);
 const ctx=await context();if(!ctx)return reply({error:'auth'},401);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
 const be=sliceBackend();if(!be.supportsOpen||!await isEntityLayout(be,ctx.owner))return reply({error:"unsupported"},501);
 const url=new URL(request.url),branch=url.searchParams.get('branch')??'';
 if(!branch)return reply({error:'invalid'},400);
 if(ctx.branches&&!ctx.branches.includes(branch))return reply({error:'forbidden'},403);
 const meta=await readSpaceMeta(ctx.owner);
 const cols=new Set(packetQueries(ctx,meta.state.settings).flatMap(q=>q.collections as string[]));
 // The coach packet has no visits; a coach still gets the presence of his own members.
 const coachMembers=ctx.role==='coach'?coachReadableMembers(meta.state,ctx.user.userId):null;
 if(!cols.has('members')||(!cols.has('visits')&&coachMembers===null))return reply({error:'forbidden'},403);
 const out=await readOpenVisits(withScope as unknown as Scope,{owner:ctx.owner,branch});
 if(coachMembers&&out.status==='ok')return reply({...out,open:out.open.filter(v=>coachMembers.has(v.member))});
 return reply(out);
 }catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);if(e instanceof RangeError)return reply({error:'invalid'},400);if(e instanceof ReadBudgetError)return reply({error:'budget'},503);console.error('[Open Visits Error]:',e);return reply({error:'server'},500);}}
