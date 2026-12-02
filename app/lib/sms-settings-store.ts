import {withScope} from './database';
import {openSecret,sealSecret,secretsKey,smsAad,usernameHint} from './sms-secrets';
import {smsConnection,type SmsConnection} from './sms-provider';
export type SmsSettingsView={configured:boolean;usernameHint?:string;updatedAt?:string;lastTestAt?:string|null;lastTestOk?:boolean|null;testsLeft:number;source?:'server'};
export async function saveSmsCredentials(owner:string,branch:string,actor:string,username:string,password:string):Promise<void>{
  const key=secretsKey();if(!key)throw Error('noKey');
  await withScope(owner,c=>c.query("INSERT INTO gymos.sms_connections(owner_id,branch,username_sealed,password_sealed,username_hint,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,$6,now()) ON CONFLICT(owner_id,branch) DO UPDATE SET username_sealed=EXCLUDED.username_sealed,password_sealed=EXCLUDED.password_sealed,username_hint=EXCLUDED.username_hint,updated_by=EXCLUDED.updated_by,updated_at=now(),tests_day=NULL,tests_count=0,last_test_at=NULL,last_test_ok=NULL",[owner,branch,sealSecret(username,key,smsAad(owner,branch,'username')),sealSecret(password,key,smsAad(owner,branch,'password')),usernameHint(username),actor]));
}
export async function deleteSmsCredentials(owner:string,branch:string):Promise<void>{await withScope(owner,c=>c.query('DELETE FROM gymos.sms_connections WHERE owner_id=$1 AND branch=$2',[owner,branch]));}
export async function readSmsView(owner:string,branch:string,day:string,limit:number,envRaw:string='[]'):Promise<SmsSettingsView>{
  const row=(await withScope(owner,c=>c.query('SELECT username_hint,updated_at,tests_day,tests_count,last_test_at,last_test_ok FROM gymos.sms_connections WHERE owner_id=$1 AND branch=$2',[owner,branch]))).rows[0] as {username_hint:string;updated_at:Date;tests_day:string|null;tests_count:number;last_test_at:Date|null;last_test_ok:boolean|null}|undefined;
  if(!row){
    /* A club wired through the server config (GYMOS_SMS_CONNECTIONS) sends fine, so show it as connected; saving in the form moves it into the table. */
    try{const c=smsConnection(owner,branch,envRaw);if(c.provider==='smsgate')return{configured:true,source:'server',usernameHint:usernameHint(c.username),testsLeft:0};}catch{/* not wired through server config either */}
    return{configured:false,testsLeft:limit};
  }
  return{configured:true,usernameHint:row.username_hint,updatedAt:new Date(row.updated_at).toISOString(),lastTestAt:row.last_test_at?new Date(row.last_test_at).toISOString():null,lastTestOk:row.last_test_ok,testsLeft:Math.max(0,limit-(row.tests_day===day?row.tests_count:0))};
}
/** Reserve one test send for today; false when the daily limit is used up. */
export async function reserveSmsTest(owner:string,branch:string,day:string,limit:number):Promise<boolean>{
  const r=await withScope(owner,c=>c.query("UPDATE gymos.sms_connections SET tests_count=CASE WHEN tests_day=$3 THEN tests_count+1 ELSE 1 END,tests_day=$3 WHERE owner_id=$1 AND branch=$2 AND (tests_day IS DISTINCT FROM $3 OR tests_count<$4) RETURNING 1",[owner,branch,day,limit]));
  return (r.rowCount??0)>0;
}
export async function recordSmsTest(owner:string,branch:string,ok:boolean):Promise<void>{await withScope(owner,c=>c.query('UPDATE gymos.sms_connections SET last_test_at=now(),last_test_ok=$3 WHERE owner_id=$1 AND branch=$2',[owner,branch,ok]));}
/** Club-entered credentials first; the server env row stays as the fallback for clubs that have none. */
export async function resolveSmsConnection(owner:string,branch:string,envRaw:string):Promise<SmsConnection>{
  const key=secretsKey();
  if(key){const row=(await withScope(owner,c=>c.query('SELECT username_sealed,password_sealed FROM gymos.sms_connections WHERE owner_id=$1 AND branch=$2',[owner,branch]))).rows[0] as {username_sealed:string;password_sealed:string}|undefined;
    if(row)return{provider:'smsgate',owner,branch,dailyLimit:50,username:openSecret(row.username_sealed,key,smsAad(owner,branch,'username')),password:openSecret(row.password_sealed,key,smsAad(owner,branch,'password'))};}
  return smsConnection(owner,branch,envRaw);
}
