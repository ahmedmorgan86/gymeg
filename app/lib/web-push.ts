import {enqueueHelperAlert} from './helper-notifications.ts';
import 'server-only';
import webPush from 'web-push';
import {withScope} from './database';
import {decryptPushSubscription,pushEncryptionConfigured,vapidPairMatches} from './push-crypto';
import {sendCommunityFcm,firebaseMessagingConfigured} from './firebase-messaging';
import {isFirestorePersistence} from './firestore-db.ts';
import {eligibleWebPushSubscriptions} from './firestore-web-push';
export type PushRecipient='staff'|'member';
const subject=()=>process.env.GYMEG_VAPID_SUBJECT?.trim()||'';
const publicKey=()=>process.env.GYMEG_VAPID_PUBLIC_KEY?.trim()||'';
const privateKey=()=>process.env.GYMEG_VAPID_PRIVATE_KEY?.trim()||'';
export function webPushConfigured(){
 const publicBytes=Buffer.from(publicKey(),'base64url'),privateBytes=Buffer.from(privateKey(),'base64url');
 return Boolean(pushEncryptionConfigured()&&(subject().startsWith('mailto:')||subject().startsWith('https://'))&&publicBytes.length===65&&privateBytes.length===32&&vapidPairMatches(publicKey(),privateKey()));
}
export function webPushPublicKey(){return publicKey();}

/** Deliver generic, privacy-preserving chat alerts only within one active club branch. */
const DEFAULT_CLUB_BODY='وصلتك رسالة جديدة من ناديك / You have a new club message.';
/** The club's own name for the notification title (shown only to that club's staff and members). Falls back to 'GymEG' when unreadable, unnamed or on Firestore. */
export async function clubPushTitle(owner:string):Promise<string>{
 if(isFirestorePersistence())return 'GymEG';
 try{
  const name=await withScope(owner,async client=>String((await client.query("SELECT payload::jsonb->'settings'->>'name' AS name FROM gymos.gym_states WHERE user_id=$1",[owner])).rows[0]?.name??''));
  const clean=name.replace(/\s+/g,' ').trim().slice(0,60);
  return clean||'GymEG';
 }catch{return 'GymEG';}
}
export async function sendCommunityPush(owner:string,branch:string,recipient:PushRecipient,recipientId:string|null,url:'/member'|'/clubs',tag:string,original?:{title:string;body:string}){
 const title=!original||original.title==='GymEG'?await clubPushTitle(owner):original.title;
 const message={title,body:original?.body??(title==='GymEG'?DEFAULT_CLUB_BODY:`رسالة جديدة من ${title} / New message from ${title}`)};
 if(recipient==='staff')await enqueueHelperAlert(owner,{branch,title:message.title,body:message.body,url});
 const webConfigured=webPushConfigured(),fcmConfigured=firebaseMessagingConfigured();
 if(!webConfigured&&!fcmConfigured)return {configured:false,sent:0,failed:0,detail:{webConfigured,native:null}};
 const native=await sendCommunityFcm(owner,branch,recipient,recipientId,url,tag,message);
 if(!webConfigured)return {...native,detail:{webConfigured,native}};
 if(isFirestorePersistence()){
  const rows=await eligibleWebPushSubscriptions(owner,branch,recipient,recipientId);
  webPush.setVapidDetails(subject(),publicKey(),privateKey());
  let sent=0,failed=0;
  await Promise.all(rows.map(async row=>{
   let subscription;
   try{subscription=decryptPushSubscription(row.subscription_ciphertext);}
   catch{
    // A subscription written under a retired push key can never be delivered to again; drop it so it
    // stops counting as a failure on every send.
    failed++;await row.ref.delete().catch(()=>undefined);return;
   }
   try{await webPush.sendNotification(subscription,JSON.stringify({title:message.title,body:message.body,url,tag:'club-message-'+tag.slice(0,24)}),{TTL:120,urgency:'high',timeout:8000});sent++;}
   catch(error){failed++;if([404,410].includes(Number((error as {statusCode?:unknown})?.statusCode)))await row.ref.delete();}
  }));
  return {configured:true,sent:sent+native.sent,failed:failed+native.failed,detail:{webConfigured,web:{sent,failed},native}};
 }
 const rows=await withScope(owner,async client=>(await client.query(
  `SELECT p.subscription_id,p.subscription_ciphertext
     FROM gymos.push_subscriptions p
    WHERE p.owner_id=$1 AND p.branch=$2 AND p.recipient_type=$3
      AND ($4::text IS NULL OR p.recipient_id=$4)
      AND (p.recipient_type='member' OR p.recipient_id=$1 OR EXISTS(
        SELECT 1 FROM gymos.tenant_memberships m JOIN gymos.tenants t ON t.id=m.tenant_id
         WHERE t.storage_key=p.owner_id AND m.user_id=p.recipient_id AND m.role IN ('owner','manager') AND NOT m.revoked
           AND (m.branches IS NULL OR m.branches ? p.branch)
      ) OR EXISTS(
        SELECT 1 FROM gymos.gym_access a WHERE a.owner_id=p.owner_id AND a.user_id=p.recipient_id AND a.role IN ('owner','manager') AND a.revoked=0
          AND (a.branches IS NULL OR a.branches::jsonb ? p.branch)
      ))
    ORDER BY p.created_at DESC LIMIT 250`,[owner,branch,recipient,recipientId])).rows);
 if(!rows.length)return {configured:true,sent:native.sent,failed:native.failed};
 webPush.setVapidDetails(subject(),publicKey(),privateKey());
 let sent=0,failed=0;
 await Promise.all(rows.map(async row=>{
  const drop=()=>withScope(owner,client=>client.query('DELETE FROM gymos.push_subscriptions WHERE owner_id=$1 AND subscription_id=$2',[owner,row.subscription_id]).then(()=>undefined)).catch(()=>undefined);
  let subscription:ReturnType<typeof decryptPushSubscription>;
  try{subscription=decryptPushSubscription(String(row.subscription_ciphertext));}
  catch{
   // A subscription written under a retired push key can never be delivered to again; drop it so it
   // stops counting as a failure on every send.
   failed++;await drop();return;
  }
  try{
   await webPush.sendNotification(subscription,JSON.stringify({title:message.title,body:message.body,url,tag:'club-message-'+tag.slice(0,24)}),{TTL:120,urgency:'high',timeout:8000});sent++;
  }catch(error){failed++;const status=Number((error as {statusCode?:unknown})?.statusCode);if(status===404||status===410)await drop();}
 }));
 return {configured:true,sent:sent+native.sent,failed:failed+native.failed,detail:{webConfigured,web:{sent,failed},native}};
}
