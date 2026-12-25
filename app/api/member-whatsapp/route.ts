import {CONSENT_TEXT_VERSION, consentText} from '../../lib/whatsapp-consent-text';
import {consentTextHash} from '../../lib/whatsapp-consent-hash';
import {z} from 'zod';
import {codeMemberIdentity} from '../../lib/member-code-session';
import {readSpace,reply,sameOrigin} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {displayDate} from '../../lib/display-date';
import {dayAt} from '../../lib/domain';
import {firstNameOf} from '../../lib/member-name';
import {displayExpiry} from '../../lib/membership-periods';
import {withScope} from '../../lib/database';
import {isFirestorePersistence} from '../../lib/firestore-db';

const bodySchema=z.object({enabled:z.boolean(),lang:z.enum(['ar','en']).optional()}).strict();

// The member's own WhatsApp consent. Consent is never assumed: the card starts off
// unless the member (or staff, before this screen existed) turned it on, and the
// record keeps who set it and when so the club can tell the difference.
export async function GET(request:Request){
  try{
    const identity=await codeMemberIdentity(request);
    if(!identity)return reply({error:'auth'},401);
    const {state}=await readSpace(identity.owner_id);
    const member=state.members.find(m=>m.id===identity.member_id&&m.branch===identity.branch&&!m.demo&&!m.archived);
    if(!member)return reply({error:'notLinked'},404);
    const lang=member.waLang==='en'?'en':'ar';
    return reply({enabled:member.whatsapp?.enabled===true,at:member.whatsapp?.at??null,actor:member.whatsapp?.actor??null,lang:member.waLang??'',optedOut:await optedOut(identity.owner_id,member.phone),sample:await sample(identity.owner_id,state.settings.name,lang,displayExpiry(member,dayAt(new Date().toISOString(),state.settings.timezone)),state.settings.timezone)});
  }catch{return reply({error:'unavailable'},503);}
}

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
    const current=await readSpace(identity.owner_id);
    const member=current.state.members.find(m=>m.id===identity.member_id&&m.branch===identity.branch&&!m.demo&&!m.archived);
    if(!member)return reply({error:'notLinked'},404);
    const next=structuredClone(current.state);
    const m=next.members.find(x=>x.id===member.id)!;
    const now=new Date().toISOString();
    // Same record as the reception page, marked with the door the answer came through, and the
    // sentence the member actually read.
    const agreed=consentText(member.waLang==='en'?'en':'ar',firstNameOf(member.name),current.state.settings?.name?.trim()||'GymEG');
    m.whatsapp={enabled:body.enabled,at:now,actor:'member',method:'app',phone:member.phone,text:agreed,textVersion:CONSENT_TEXT_VERSION,textHash:consentTextHash(agreed)};
    if(body.lang)m.waLang=body.lang;
    next.events.push({id:crypto.randomUUID(),branch:m.branch,at:now,kind:'member.whatsapp.consent',subject:m.id,actor:m.id});
    if(!await persistSpace(identity.owner_id,current,next))return reply({error:'conflict'},409);
    return reply({ok:true,enabled:body.enabled,at:now,actor:'member'});
  }catch(error){
    if(error instanceof z.ZodError||error instanceof SyntaxError)return reply({error:'invalid'},400);
    return reply({error:'unavailable'},503);
  }
}

async function optedOut(owner:string,phone:string){
  try{
    const {whatsappPhoneDigest}=await import('../../lib/whatsapp-server');
    const digest=whatsappPhoneDigest(phone);
    if(!digest)return false;
    return await withScope(owner,async c=>(await c.query('SELECT gymos.whatsapp_opted_out($1,$2) AS out',[owner,digest])).rows[0]?.out===true);
  }catch{return false;}
}

// One real example of what the club would send, in the member's language: the club's
// own enabled rule when it has one, otherwise the renewal reminder every club sends.
async function sample(owner:string,club:string,lang:'ar'|'en',expires:string,timezone:string){
  let rule:{kind?:string;messageText?:string;template?:string}|undefined;
  if(!isFirestorePersistence()){
    try{rule=(await withScope(owner,async c=>(await c.query("SELECT payload FROM gymos.whatsapp_rules WHERE owner_id=$1 AND (payload->>'enabled')='true' ORDER BY created_at LIMIT 1",[owner])).rows[0]?.payload)) as typeof rule;}catch{rule=undefined;}
  }
  const name=lang==='ar'?'عميلنا العزيز':'Dear member';
  const when=displayDate(expires);
  if(rule?.messageText)return rule.messageText.replaceAll('{name}',name).replaceAll('{gym}',club).replaceAll('{expires}',when);
  return lang==='ar'
    ?`أهلًا ${name}، تذكير من ${club}: اشتراكك بينتهي يوم ${when}. للتجديد تواصل مع الاستقبال.`
    :`Hello ${name}, a reminder from ${club}: your membership ends on ${when}. Contact reception to renew.`;
}

// keep the timezone helper referenced for the date convention used by the club
void dayAt;
