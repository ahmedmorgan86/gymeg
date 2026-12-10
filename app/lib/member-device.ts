import {getPool} from './database';
import {memberCodeHash,memberSessionToken} from './member-code';

export type MemberSessionIdentity={owner_id:string;member_id:string;version:number};

/** The member behind the current session cookie, or null. RLS answers only for this session. */
export async function memberSessionIdentity(request:Request):Promise<MemberSessionIdentity|null>{
 const token=memberSessionToken(request);
 if(!token)return null;
 const digest=memberCodeHash(token);
 const client=await getPool().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.member_session',$1,true)",[digest]);
  const row=(await client.query('SELECT owner_id,member_id,version FROM gymos.member_code_sessions WHERE session_hash=$1 AND expires_at>now()',[digest])).rows[0] as MemberSessionIdentity|undefined;
  await client.query('COMMIT');
  return row??null;
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

/** Count one attempt against a bucket and say whether it is over the limit. Mirrors the phone-login buckets. */
export async function memberAttemptOverLimit(client:{query:(text:string,values?:unknown[])=>Promise<{rows:Record<string,unknown>[]}>},bucket:string,limit:number):Promise<boolean>{
 await client.query("SELECT set_config('app.member_attempt',$1,true)",[bucket]);
 const rows=(await client.query("INSERT INTO gymos.member_code_attempts(bucket) VALUES($1) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN member_code_attempts.started_at<now()-interval '15 minutes' THEN 1 ELSE member_code_attempts.attempts+1 END,started_at=CASE WHEN member_code_attempts.started_at<now()-interval '15 minutes' THEN now() ELSE member_code_attempts.started_at END RETURNING attempts",[bucket])).rows;
 return Number(rows[0]?.attempts??1)>limit;
}
