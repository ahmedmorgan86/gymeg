import {automatedWhatsAppAllowed,quietWindowFor} from './whatsapp-quiet-hours';
import {readSpaceCore} from './server-workspace';
import {sendCommunityPush} from './web-push';
import {dayAt,newPulseInsights} from './domain';

/**
 * Daily owner alert: tells the club's owner/manager devices that Pulse has new follow-ups.
 * Generic text only (no member names or counts), club name as title, at most one push per branch per run
 * and each member+rule pair is announced at most once per 7 days. Free Firebase/web push only; writes nothing.
 */
export async function notifyPulseUpdates(owner:string,nowIso=new Date().toISOString()){
 const {state}=await readSpaceCore(owner);
 if(!automatedWhatsAppAllowed(nowIso,state.settings.timezone,quietWindowFor(state.settings)))return 0;
 const day=dayAt(nowIso,state.settings.timezone);
 let sent=0;
 for(const branch of state.branches){
  if(!newPulseInsights(state,day,branch.id).length)continue;
  const result=await sendCommunityPush(owner,branch.id,'staff',null,'/clubs','pulse-'+day,{title:'GymEG',body:'لديك متابعات جديدة في Pulse / You have new follow-ups in Pulse'});
  sent+=result.sent;
 }
 return sent;
}
