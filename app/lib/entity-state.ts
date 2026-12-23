import type {GymState} from './domain.ts';
export const collections=['shifts','coaches','coachOffers','coaching','coachPayouts','cashClosures','suppliers','members','visits','payments','classes','pulse','events','receipts','announcements','products','stockLots','shopSales','plans','promotions','invoices','followUps','programs','trainingAssignments','trainingSessions'] as const;
export type Entity={collection:string;entity_id:string;position:number;branch:string|null;payload:Record<string,unknown>};
export function splitState(state:GymState){const metadata=structuredClone(state) as unknown as Record<string,unknown>;const entities:Entity[]=[],photos:Record<string,string>={};for(const collection of collections){const rows=(metadata[collection]??[]) as Record<string,unknown>[];rows.forEach((payload,position)=>{if(collection==='members'&&typeof payload.photo==='string'){photos[String(payload.id)]=payload.photo;delete payload.photo;}entities.push({collection,entity_id:String(payload.id),position,branch:typeof payload.branch==='string'?payload.branch:null,payload});});delete metadata[collection];}metadata._entityStorage=1;return{metadata,entities,photos};}
/** Writes the entity layout for a club in the transaction that owns its row.
 *
 * A club is created once, by whichever path creates it: the commercial create/setup flow, or a read
 * that found no row. Every one of those paths has to write the layout, not just the legacy payload:
 * `_entityStorage` is what the bounded reads check, and a payload without it answers 501 on nine
 * endpoints - which is the first screen a new customer sees. Writing it here means the creation
 * path and the read path cannot drift apart again.
 */
export async function writeEntityLayout(client:{query:(text:string,values?:unknown[])=>Promise<unknown>},owner:string,state:GymState){
 const {metadata,entities,photos}=splitState(state);
 if(entities.length)await client.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) SELECT $1,x.collection,x.entity_id,x.position,x.branch,x.payload FROM jsonb_to_recordset($2::jsonb) AS x(collection text,entity_id text,position integer,branch text,payload jsonb) ON CONFLICT(owner_id,collection,entity_id) DO UPDATE SET position=excluded.position,branch=excluded.branch,payload=excluded.payload',[owner,JSON.stringify(entities)]);
 for(const [id,content]of Object.entries(photos))await client.query('INSERT INTO gymos.gym_photos(owner_id,member_id,content) VALUES($1,$2,$3) ON CONFLICT(owner_id,member_id) DO UPDATE SET content=excluded.content',[owner,id,content]);
 await client.query('UPDATE gymos.gym_states SET payload=$1,updated_at=$2 WHERE user_id=$3',[JSON.stringify(metadata),new Date().toISOString(),owner]);
 return metadata;
}

export function assembleState(metadata:Record<string,unknown>,entities:Entity[],photos:Record<string,string>):GymState{const state=structuredClone(metadata);delete state._entityStorage;delete state._activityArchive;for(const collection of collections)state[collection]=[];for(const entity of [...entities].sort((a,b)=>a.position-b.position)){if(!collections.includes(entity.collection as typeof collections[number]))throw Error('Invalid collection');const payload=structuredClone(entity.payload);if(entity.collection==='members'&&photos[entity.entity_id])payload.photo=photos[entity.entity_id];(state[entity.collection] as unknown[]).push(payload);}(state.events as {at:string;id:string}[]).sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));return state as unknown as GymState;}

export function entityChanges(before:Entity[],after:Entity[],first=false){
 const previous=new Map(before.map(e=>[e.collection+':'+e.entity_id,e]));
 const retained=new Set(after.map(e=>e.collection+':'+e.entity_id));
 const upserts=after.filter(e=>{const old=previous.get(e.collection+':'+e.entity_id);return first||JSON.stringify(e.collection==='events'?old?.payload:old)!==JSON.stringify(e.collection==='events'?e.payload:e);});
 return{upserts,removed:before.filter(e=>!retained.has(e.collection+':'+e.entity_id))};
}
