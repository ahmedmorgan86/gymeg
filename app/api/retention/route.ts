import {z} from 'zod';
import {CommercialError} from '../../lib/licensing';
import {context,reply,sameOrigin} from '../../lib/server-workspace';
import {RETENTION_DAYS,archiveOldRows,restoreRows,retentionSnapshot,type RetentionTable} from '../../lib/retention-archive';

export const dynamic='force-dynamic';
/**
 * The failure class, so the club and the operator can tell a missing archive table
 * from a permission problem without reading the server log. It never carries the
 * SQL text, only which of the known shapes it was.
 */
function retentionReason(error:unknown){
  const message=error instanceof Error?error.message:'';
  if(/archiveUnavailable/.test(message))return 'firestore';
  if(/does not exist/i.test(message))return 'archiveMissing';
  if(/permission denied|insufficient privilege/i.test(message))return 'permission';
  if(/timeout|timed out/i.test(message))return 'timeout';
  return 'sql';
}

const bodySchema=z.object({table:z.enum(['workspaceEvents','whatsappMessages','visits','invoices']),action:z.enum(['archive','restore']),ids:z.array(z.string().min(1).max(200)).max(500).optional()}).strict();

/**
 * The club's own view of what is archived and what is about to be, plus the two
 * actions: archive the rows past their window, or put archived rows back. Only the
 * owner runs either one, and both are the same reversible move the library makes.
 */
export async function GET(){
  try{
    const ctx=await context();
    if(!ctx)return reply({error:'auth'},401);
    if(!['owner','manager'].includes(ctx.role))return reply({error:'forbidden'},403);
    return reply({retentionDays:RETENTION_DAYS,tables:await retentionSnapshot(ctx.owner)});
  }catch(error){
    if(error instanceof CommercialError)return reply({error:error.code},error.status);
    console.error('retention_failed', error);
    return reply({error:'unavailable',reason:retentionReason(error)},503);
  }
}

export async function POST(request:Request){
  try{
    if(!sameOrigin(request))return reply({error:'origin'},403);
    if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
    const ctx=await context();
    if(!ctx)return reply({error:'auth'},401);
    if(ctx.role!=='owner')return reply({error:'forbidden'},403);
    const raw=await request.text();
    if(raw.length>20000)return reply({error:'limit'},413);
    const body=bodySchema.parse(JSON.parse(raw));
    const result=body.action==='archive'
      ?await archiveOldRows(ctx.owner,body.table as RetentionTable)
      :await restoreRows(ctx.owner,body.table as RetentionTable,body.ids);
    return reply({ok:true,...result,tables:await retentionSnapshot(ctx.owner)});
  }catch(error){
    if(error instanceof CommercialError)return reply({error:error.code},error.status);
    if(error instanceof z.ZodError||error instanceof SyntaxError)return reply({error:'invalid'},400);
    console.error('retention_failed', error);
    return reply({error:'unavailable',reason:retentionReason(error)},503);
  }
}
