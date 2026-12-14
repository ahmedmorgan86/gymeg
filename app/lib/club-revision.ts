import {withScope} from './database.ts';
import {isFirestorePersistence} from './firestore-db.ts';

/**
 * The one value a minute poll needs before it decides to fetch anything.
 *
 * The club's revision is bumped by every write to its state, so a poll can ask
 * "has anything changed" for a few hundred bytes and only pull the member view
 * when the answer is yes. It is a single row of a single column: no payload.
 */
export async function readClubRevision(owner:string):Promise<number|null>{
  if(isFirestorePersistence())return null;
  try{
    const row=await withScope(owner,async c=>(await c.query('SELECT revision FROM gymos.gym_states WHERE user_id=$1',[owner])).rows[0] as {revision:number|string}|undefined);
    const value=Number(row?.revision);
    return Number.isFinite(value)?value:null;
  }catch{
    return null;
  }
}
