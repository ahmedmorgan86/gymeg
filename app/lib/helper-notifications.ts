import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {withScope} from './database.ts';
import {isFirestorePersistence} from './firestore-db.ts';

// A paired Windows helper gets one opaque token. The server keeps only its hash, so a
// database reader cannot turn it back into a working credential, and revoking a device
// takes effect on its next poll.
const b64=(value:string)=>Buffer.from(value,'utf8').toString('base64url');
const tokenHash=(secret:string)=>createHash('sha256').update('gymeg-helper-v1:'+secret).digest('hex');

export type HelperToken={owner:string;deviceId:string;secret:string};

export function mintHelperToken(owner:string){
 const deviceId=randomBytes(9).toString('base64url'),secret=randomBytes(32).toString('base64url');
 return {deviceId,secret,token:b64(owner)+'.'+deviceId+'.'+secret};
}

/** Parses and shape-checks a helper token. It proves nothing on its own: the hash is checked against the device row. */
export function readHelperToken(raw:string):HelperToken|null{
 const parts=raw.split('.');
 if(parts.length!==3)return null;
 const [ref,deviceId,secret]=parts;
 if(!/^[A-Za-z0-9_-]{1,400}$/.test(ref)||!/^[A-Za-z0-9_-]{6,40}$/.test(deviceId)||!/^[A-Za-z0-9_-]{40,60}$/.test(secret))return null;
 let owner:string;
 try{owner=Buffer.from(ref,'base64url').toString('utf8');}catch{return null;}
 if(!owner||b64(owner)!==ref)return null;
 return {owner,deviceId,secret};
}

export async function registerHelperDevice(owner:string,deviceId:string,secret:string,name:string){
 if(isFirestorePersistence())return false;
 await withScope(owner,client=>client.query(
  `INSERT INTO gymos.helper_devices(owner_id,device_id,token_hash,name) VALUES($1,$2,$3,$4)
   ON CONFLICT(owner_id,device_id) DO UPDATE SET token_hash=excluded.token_hash,name=excluded.name,revoked=false`,
  [owner,deviceId,tokenHash(secret),name.slice(0,120)]));
 return true;
}

export async function verifyHelperDevice(token:HelperToken){
 if(isFirestorePersistence())return false;
 const row=(await withScope(token.owner,client=>client.query(
  'SELECT token_hash,revoked FROM gymos.helper_devices WHERE owner_id=$1 AND device_id=$2',
  [token.owner,token.deviceId]))).rows[0] as {token_hash:string;revoked:boolean}|undefined;
 if(!row||row.revoked)return false;
 const expected=Buffer.from(String(row.token_hash)),given=Buffer.from(tokenHash(token.secret));
 if(expected.length!==given.length||!timingSafeEqual(expected,given))return false;
 await withScope(token.owner,client=>client.query('UPDATE gymos.helper_devices SET last_seen_at=now() WHERE owner_id=$1 AND device_id=$2',[token.owner,token.deviceId]));
 return true;
}

export async function revokeHelperDevice(owner:string,deviceId:string){
 if(isFirestorePersistence())return false;
 await withScope(owner,client=>client.query('UPDATE gymos.helper_devices SET revoked=true WHERE owner_id=$1 AND device_id=$2',[owner,deviceId]));
 return true;
}

export async function helperDevices(owner:string){
 if(isFirestorePersistence())return [];
 return (await withScope(owner,client=>client.query(
  'SELECT device_id,name,created_at,last_seen_at,revoked FROM gymos.helper_devices WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 20',
  [owner]))).rows;
}

/** Queues one alert for the owner's paired PCs. A failure here must never break the push it describes. */
export async function enqueueHelperAlert(owner:string,alert:{branch:string;title:string;body:string;url:string}){
 try{
  if(isFirestorePersistence())return;
  await withScope(owner,client=>client.query(
   `INSERT INTO gymos.helper_alerts(owner_id,id,branch,title,body,url) VALUES($1,$2,$3,$4,$5,$6)`,
   [owner,randomBytes(12).toString('hex'),alert.branch,alert.title.slice(0,200),alert.body.slice(0,400),alert.url]));
 }catch(error){
  console.warn('helper alert enqueue failed',error);
 }
}

/** Hands the oldest undelivered alerts to the helper and marks them delivered in the same statement. */
export async function claimHelperAlerts(owner:string){
 if(isFirestorePersistence())return [];
 return (await withScope(owner,client=>client.query(
  `UPDATE gymos.helper_alerts SET delivered_at=now()
    WHERE owner_id=$1 AND id IN (SELECT id FROM gymos.helper_alerts WHERE owner_id=$1 AND delivered_at IS NULL ORDER BY created_at LIMIT 10)
    RETURNING id,title,body,url,created_at`,
  [owner]))).rows as {id:string;title:string;body:string;url:string;created_at:string}[];
}
