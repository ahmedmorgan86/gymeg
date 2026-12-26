// Reading the workspace packet from one instant.
//
// The packet used to be assembled from separate statements and checked by comparing the revision
// before and after the rows. That proves no write landed mid-read; it does not prove the rows came
// from one instant, and a revision read that is itself behind passes it. Measured on the live build,
// GET /api/workspace answered revision=453 holding 13 payments while the club was at 465 with 16.
//
// The backend now returns one REPEATABLE READ snapshot together with the owner version token taken
// inside it. The token is read again after the snapshot closes: a write in that window rebuilds the
// packet once, and a second one falls back to the full read rather than shipping an older instant.
import type {SliceBackend,SliceQuery} from './workspace-slice.ts';
import type {GymState} from './domain.ts';

export type PacketRead={current:{state:GymState;revision:number};photoVersions:Record<string,string>|undefined};

export async function readPacketSnapshot(
  be:Pick<SliceBackend,'packetSnapshot'|'freshToken'>,
  owner:string,
  queries:(metadata:Record<string,unknown>)=>SliceQuery[],
  full:()=>Promise<{state:GymState;revision:number}>,
  assemble:(metadata:Record<string,unknown>,rows:never[])=>GymState,
):Promise<PacketRead>{
  for(let attempt=0;attempt<2;attempt++){
    const snap=await be.packetSnapshot!(owner,queries,{stripLogo:true});
    if(!snap)break; // legacy layout or no entity storage: the full read owns it
    const token=await be.freshToken!(owner);
    if(token.revision===snap.revision&&token.ownerVersion===snap.ownerVersion)return{current:{state:assemble(snap.metadata,snap.rows as never),revision:snap.revision},photoVersions:snap.photoVersions};
  }
  return{current:await full(),photoVersions:undefined};
}
