import type {PoolClient} from 'pg';
import type {ClientLike} from './failover.ts';
import type {Envelope} from './workspace-envelope.ts';
import type {GymState} from './domain.ts';

/**
 * Apply a queued operation envelope to the primary, inside the drain's transaction.
 *
 * The claim in gymos.failover_applied is inserted by the caller in this same transaction, so a
 * crash after COMMIT replays nothing. Inside here the work is: read the current state, skip if
 * this envelope's receipt is already on it, otherwise apply it to the state as it is now and
 * write it back. The revision may have moved while the primary was down, which is why the
 * envelope is replayed against a fresh read rather than against a captured document; a lost
 * compare-and-set is retried on a newer read instead of failing the queue.
 */
type Reader=(owner:string)=>Promise<{state:GymState;revision:number}>;
type Persister=(client:ClientLike,owner:string,current:{state:GymState;revision:number},next:GymState)=>Promise<boolean>;
export type ReplayDeps={read?:Reader;persist?:Persister};
export async function replayEnvelope(client:ClientLike,row:{id:string;owner_id:string;operation:Envelope},deps:ReplayDeps={}):Promise<'applied'|'skipped'>{
 const {applyEnvelope,alreadyApplied}=await import('./workspace-envelope.ts');
 const readState:Reader=deps.read??(async(owner:string)=>{const {readSpaceForWrite}=await import('./server-workspace.ts');return readSpaceForWrite(owner);});
 const persist:Persister=deps.persist??(async(c,owner,current,next)=>{const {persistSpaceTx}=await import('./entity-store.ts');return persistSpaceTx(c as unknown as PoolClient,owner,current,next);});
 for(let attempt=0;attempt<3;attempt++){
  const current=await readState(row.owner_id);
  if(alreadyApplied(current.state,row.operation))return 'skipped';
  const next=applyEnvelope(current.state,row.operation,()=>crypto.randomUUID());
  if(await persist(client,row.owner_id,current,next))return 'applied';
 }
 throw new Error('failover replay could not win the revision after three attempts');
}

/**
 * Apply a queued device punch to the primary, inside the drain's transaction.
 *
 * The punch goes back through `ingestDeviceEvent`, the same function the webhook uses, which
 * ignores a punch it has already recorded, so a replay after a crash lands the same way a
 * retried webhook does. The original punch time travels with the envelope, so a gate event that
 * happened during the outage is recorded at the time it happened.
 */
export async function replayDevice(client:ClientLike,row:{id:string;owner_id:string;operation:{branch:string;device:string;at:string;input:unknown}}):Promise<'applied'|'skipped'>{
 const {readSpaceForWrite}=await import('./server-workspace.ts');
 const {persistSpaceTx}=await import('./entity-store.ts');
 const {ingestDeviceEvent}=await import('./device-bridge.ts');
 for(let attempt=0;attempt<3;attempt++){
  const current=await readSpaceForWrite(row.owner_id);
  const result=ingestDeviceEvent(current.state,row.operation.branch,row.operation.device,row.operation.input,row.operation.at,()=>crypto.randomUUID());
  if(result.duplicate)return 'skipped';
  if(await persistSpaceTx(client as unknown as PoolClient,row.owner_id,current,result.state))return 'applied';
 }
 throw new Error('failover device replay could not win the revision after three attempts');
}
