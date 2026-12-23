import {createCipheriv,createDecipheriv,createECDH,createHash,randomBytes} from 'node:crypto';
export type WebPushSubscription={endpoint:string;expirationTime:number|null;keys:{p256dh:string;auth:string}};
function encryptionKey(){const encoded=process.env.GYMEG_PUSH_SUBSCRIPTION_KEY??'';const value=Buffer.from(encoded,'base64');if(value.length!==32)throw Error('push encryption is not configured');return value;}
export function pushEncryptionConfigured(){try{encryptionKey();return true;}catch{return false;}}
export function isAllowedWebPushEndpoint(value:string){try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port)return false;const host=url.hostname.toLowerCase();return ['fcm.googleapis.com','android.googleapis.com','push.services.mozilla.com','notify.windows.com','push.apple.com'].some(domain=>host===domain||host.endsWith('.'+domain));}catch{return false;}}
export function endpointDigest(endpoint:string){return createHash('sha256').update(endpoint).digest('hex');}
export function fcmTokenDigest(token:string){return createHash('sha256').update(token).digest('hex');}
export function encryptFcmToken(token:string){if(token.length<80||token.length>4096)throw Error('invalid FCM token');const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv,{authTagLength:16}),encrypted=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);return [iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');}
export function decryptFcmToken(value:string){const [iv,tag,payload]=value.split('.');if(!iv||!tag||!payload)throw Error('invalid FCM token');const decipher=createDecipheriv('aes-256-gcm',encryptionKey(),Buffer.from(iv,'base64url'),{authTagLength:16});decipher.setAuthTag(Buffer.from(tag,'base64url'));const token=Buffer.concat([decipher.update(Buffer.from(payload,'base64url')),decipher.final()]).toString('utf8');if(token.length<80||token.length>4096)throw Error('invalid FCM token');return token;}
export function encryptPushSubscription(subscription:WebPushSubscription){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv,{authTagLength:16}),encrypted=Buffer.concat([cipher.update(JSON.stringify(subscription),'utf8'),cipher.final()]);return [iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');}
export function decryptPushSubscription(value:string):WebPushSubscription{const [iv,tag,payload]=value.split('.');if(!iv||!tag||!payload)throw Error('invalid push subscription');const decipher=createDecipheriv('aes-256-gcm',encryptionKey(),Buffer.from(iv,'base64url'),{authTagLength:16});decipher.setAuthTag(Buffer.from(tag,'base64url'));const clear=Buffer.concat([decipher.update(Buffer.from(payload,'base64url')),decipher.final()]).toString('utf8');const parsed=JSON.parse(clear) as WebPushSubscription;if(!parsed.endpoint||!parsed.keys?.p256dh||!parsed.keys?.auth)throw Error('invalid push subscription');return parsed;}

/** True when the VAPID public key really is the public half of the VAPID private key. A mismatched
 *  pair makes every browser push fail at the provider while the app looks configured, so callers
 *  must check this before claiming push is set up. */
export function vapidPairMatches(publicKey:string,privateKey:string){
 try{
  const ecdh=createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(privateKey.trim(),'base64url'));
  return ecdh.getPublicKey().toString('base64url')===publicKey.trim();
 }catch{return false;}
}
