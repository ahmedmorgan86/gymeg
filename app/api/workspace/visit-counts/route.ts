import {sliceBackend} from '../../../lib/workspace-reads';
import {isEntityLayout} from '../../../lib/member-history';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {ReadBudgetError} from '../../../lib/bounded-read';
import {CommercialError} from '../../../lib/licensing';
import {context,readSpaceMeta,reply} from '../../../lib/server-workspace';
import {withScope} from '../../../lib/database';
import {packetQueries} from '../../../lib/workspace-packet';
import {receptionPolicy} from '../../../lib/member-console';
import {readVisitCounts} from '../../../lib/visit-counts';
import type {Scope} from '../../../lib/member-console-source';
export const dynamic='force-dynamic';
/** Present, this-month and last-month visits for one branch, counted in the database. Same role and
 *  branch scope as the packet, and the same rule for who is inside as presentMemberIds. */
export async function GET(request:Request){try{
 if(process.env.GYMOS_VISIT_COUNTS==='0')return reply({error:'notFound'},404);
 const ctx=await context();if(!ctx)return reply({error:'auth'},401);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
 const be=sliceBackend();if(!be.supportsOpen||!await isEntityLayout(be,ctx.owner))return reply({error:'unsupported'},501);
 const url=new URL(request.url),branch=url.searchParams.get('branch')??'',today=url.searchParams.get('today')??'';
 if(!branch||!/^\d{4}-\d\d-\d\d$/.test(today))return reply({error:'invalid'},400);
 if(ctx.branches&&!ctx.branches.includes(branch))return reply({error:'forbidden'},403);
 const meta=await readSpaceMeta(ctx.owner);
 const cols=new Set(packetQueries(ctx,meta.state.settings).flatMap(q=>q.collections as string[]));
 if(!cols.has('visits'))return reply({error:'forbidden'},403);
 const out=await readVisitCounts(withScope as unknown as Scope,{owner:ctx.owner,branch,today,autoExitMinutes:receptionPolicy(meta.state).autoExitMinutes});
 return reply({status:'ok',...out});
 }catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);if(e instanceof RangeError)return reply({error:'invalid'},400);if(e instanceof ReadBudgetError)return reply({error:'budget'},503);console.error('visit-counts',e);return reply({error:'unavailable'},503);}}
