import type {Envelope} from './workspace-envelope.ts';
import {queueableOperation} from './workspace-envelope.ts';

/**
 * The one place a club write becomes either a write or a queued unit.
 *
 * Routes keep their own authorisation, validation and state work; this decides what happens when
 * the primary database cannot take the write. With failover off nothing changes: the error is
 * rethrown exactly as it is today. With failover on, a queueable operation is stored in the
 * mirror's queue and the caller answers that it was kept rather than lost.
 */
export type WriteOutcome={written:boolean}|{queued:true}|{refused:'notQueueable'};

const UNREACHABLE=/\b(ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN)\b|timeout exceeded when trying to connect|Connection terminated|read-only transaction/i;
const UNREACHABLE_CODES=new Set(['ECONNREFUSED','ENOTFOUND','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','EAI_AGAIN','08000','08001','08003','08006','08004','57P01','57P02','57P03','25006']);

/** True when the error is the primary being unreachable rather than the write being wrong. */
export function primaryUnreachable(error:unknown){
 if(!error)return false;
 const code=(error as {code?:unknown}).code;
 if(typeof code==='string'&&UNREACHABLE_CODES.has(code))return true;
 return UNREACHABLE.test(error instanceof Error?error.message:String(error));
}

export async function keepOrQueue(env:Envelope,write:()=>Promise<boolean>):Promise<WriteOutcome>{
 if(!queueableOperation(env.operation.type))return {refused:'notQueueable'};
 try{
  return {written:await write()};
 }catch(error){
  const {failoverEnabled,enqueueOperation}=await import('./failover.ts');
  if(!failoverEnabled()||!primaryUnreachable(error))throw error;
  await enqueueOperation(env);
  return {queued:true};
 }
}

/** The same decision for a device punch, which is replayed through the ingest, not the operation path. */
export async function keepOrQueueDevice(env:{owner:string;branch:string;device:string;at:string;input:unknown},write:()=>Promise<boolean>):Promise<WriteOutcome>{
 try{
  return {written:await write()};
 }catch(error){
  const {failoverEnabled,enqueueDevice}=await import('./failover.ts');
  if(!failoverEnabled()||!primaryUnreachable(error))throw error;
  await enqueueDevice(env);
  return {queued:true};
 }
}
