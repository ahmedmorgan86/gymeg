import {dayAt} from '../../lib/domain';
import {context,reply,sameOrigin} from '../../lib/server-workspace';
import {assertRequestTenant} from '../../lib/request-tenant';
import {licenseState} from '../../lib/licensing';
import {normalizeMemberPhone} from '../../lib/member-phone';
import {submitSms} from '../../lib/sms-provider';
import {branchSchema,credentialsSchema,secretsKey,TESTS_PER_DAY,TEST_TEXT} from '../../lib/sms-secrets';
import {deleteSmsCredentials,readSmsView,recordSmsTest,reserveSmsTest,resolveSmsConnection,saveSmsCredentials} from '../../lib/sms-settings-store';
import {verifySmsGate} from '../../lib/sms-gate-verify';
/** Club manager SMS settings. Passwords are write-only: no response, log line or error ever carries them. Roles: owner and manager, limited to their own branches. */
async function gate(request:Request,write:boolean){
  if(write&&!sameOrigin(request))return{res:reply({error:'origin'},403)};
  const ctx=await context();if(!ctx||!['owner','manager'].includes(ctx.role))return{res:reply({error:'forbidden'},403)};
  assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
  if(write&&ctx.license&&!licenseState(ctx.license).writable)return{res:reply({error:'licenseReadOnly'},403)};
  if(!secretsKey())return{res:reply({error:'notConfigured'},503)};
  return{ctx};
}
// The club's day is Cairo's day: a UTC date would hand a manager a fresh set
// of test messages and yesterday's usage between midnight and 02:00.
const today=()=>dayAt(new Date().toISOString(),'Africa/Cairo');
export async function GET(request:Request){
  try{
    const g=await gate(request,false);if(!g.ctx)return g.res;const branch=branchSchema.safeParse(new URL(request.url).searchParams.get('branch'));
    if(!branch.success)return reply({error:'invalid'},400);if(g.ctx.branches&&!g.ctx.branches.includes(branch.data))return reply({error:'forbidden'},403);
    return reply({...await readSmsView(g.ctx.owner,branch.data,today(),TESTS_PER_DAY,process.env.GYMOS_SMS_CONNECTIONS??'[]'),enabled:process.env.GYMOS_SMS_ENABLED==='1'});
  }catch{return reply({error:'unavailable'},503);}
}
export async function POST(request:Request){
  try{
    const g=await gate(request,true);if(!g.ctx)return g.res;const ctx=g.ctx;
    if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
    const raw=await request.text();if(raw.length>1024)return reply({error:'limit'},413);
    let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return reply({error:'invalid'},400);}
    const branch=branchSchema.safeParse(body.branch);if(!branch.success||typeof body.action!=='string')return reply({error:'invalid'},400);
    if(ctx.branches&&!ctx.branches.includes(branch.data))return reply({error:'forbidden'},403);
    if(body.action==='save'){
      const creds=credentialsSchema.safeParse({username:body.username,password:body.password});if(!creds.success)return reply({error:'invalidCredentials'},400);
      const verdict=await verifySmsGate(creds.data.username,creds.data.password);if(verdict!=='ok')return reply({error:verdict},verdict==='unreachable'?502:422);
      await saveSmsCredentials(ctx.owner,branch.data,ctx.user.userId,creds.data.username,creds.data.password);
      return reply({ok:true,...await readSmsView(ctx.owner,branch.data,today(),TESTS_PER_DAY)});
    }
    if(body.action==='remove'){await deleteSmsCredentials(ctx.owner,branch.data);return reply({ok:true,configured:false});}
    if(body.action==='test'){
      if(process.env.GYMOS_SMS_ENABLED!=='1')return reply({error:'notEnabled'},503);
      const to=typeof body.to==='string'?normalizeMemberPhone(body.to):null;if(!to||!/^\+[1-9]\d{7,14}$/.test(to))return reply({error:'invalidNumber'},400);
      const view=await readSmsView(ctx.owner,branch.data,today(),TESTS_PER_DAY,process.env.GYMOS_SMS_CONNECTIONS??'[]');if(!view.configured)return reply({error:'notConfigured'},409);if(view.source==='server')return reply({error:'serverManaged'},409);
      if(!await reserveSmsTest(ctx.owner,branch.data,today(),TESTS_PER_DAY))return reply({error:'testLimit'},429);
      let ok=false;try{const config=await resolveSmsConnection(ctx.owner,branch.data,'[]');await submitSms(config,to,TEST_TEXT);ok=true;}catch{/* outcome recorded below */}
      await recordSmsTest(ctx.owner,branch.data,ok);return reply({ok},ok?200:502);
    }
    return reply({error:'invalid'},400);
  }catch{return reply({error:'unavailable'},503);}
}
