import {createHash} from 'node:crypto';
import {applyOperation} from './domain.ts';
import type {GymState} from './domain.ts';

/**
 * The replayable unit for a club write.
 *
 * The app persists a whole club state document with a revision compare-and-set, so a queued
 * write cannot be "the resulting state": by the time the primary is back, other writes may have
 * moved it, and replaying a stale document would either conflict or clobber them. The unit is
 * therefore the operation envelope the client already sent - the same shape the workspace route
 * applies - replayed through the same function, with the same receipt for dedupe and the same
 * timestamp, so a check-in kept during an outage lands with the time it actually happened rather
 * than the time the drain ran.
 */
export type Envelope={
  owner:string;
  requestId:string;
  actorId:string;
  actorName:string;
  at:string;
  operation:{type:string}&Record<string,unknown>;
};

export const envelopeReceipt=(env:Envelope)=>env.actorId+':'+env.requestId;

/**
 * The digest the workspace route already computes for a request: SHA-256 hex of the operation
 * JSON. A repeated request id carrying a different digest is two different writes competing for
 * one receipt, which is a hard failure, not a retry.
 */
export const envelopeDigest=(env:Envelope)=>createHash('sha256').update(JSON.stringify(env.operation)).digest('hex');

/** Apply an envelope to a state exactly as the workspace route does, receipt included. */
export function applyEnvelope(state:GymState,env:Envelope,newId:()=>string):GymState{
  let next=applyOperation(state,env.operation as never,env.at,env.actorName,newId);
  // member.save also issues the card, in the route and here: a member created offline must not
  // arrive without one.
  if(env.operation.type==='member.save'&&!env.operation.id){
    const added=next.members.at(-1);
    if(added)next=applyOperation(next,{type:'card.issue',branch:String(env.operation.branch??''),id:added.id} as never,env.at,env.actorName,newId);
  }
  const receipt=envelopeReceipt(env);
  next.receipts.push({id:receipt,digest:''});
  if(next.receipts.length>1000)next.receipts.shift();
  return next;
}

/** True when this envelope has already been applied to the given state. */
export const alreadyApplied=(state:GymState,env:Envelope)=>state.receipts.some(receipt=>receipt.id===envelopeReceipt(env));

/** Operations that must never be queued: money moves and messages that already left. */
const NEVER_QUEUE=new Set(['payment.gateway.save','payment.record','invoice.email','member.message','community.post','pulse.decide','sms.send']);
export const queueableOperation=(type:string)=>!NEVER_QUEUE.has(type);
