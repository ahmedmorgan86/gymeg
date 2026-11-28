import {createHash} from 'node:crypto';
/** Photos are stored outside the member row, so a delta that replaces a member row would drop (or never show) the photo. Attach the same versioned photo URL the full packet uses. */
export type DeltaLike={eventType?:string;collection?:string;entityId?:string;payload?:unknown};
export function memberPhotoUrl(tenantId:string,memberId:string,version:string){return '/api/member-photo?owner='+encodeURIComponent(tenantId)+'&id='+encodeURIComponent(memberId)+'&v='+version;}
export function photoVersion(content:string){return createHash('sha256').update(content).digest('hex').slice(0,16);}
export function memberUpsertIds(events:DeltaLike[]){return [...new Set(events.filter(e=>e.eventType==='entity.upsert'&&e.collection==='members'&&e.entityId).map(e=>String(e.entityId)))];}
export function attachMemberPhotos<T extends DeltaLike>(events:T[],tenantId:string,versions:Record<string,string>):T[]{
 return events.map(e=>{
  if(e.eventType!=='entity.upsert'||e.collection!=='members'||!e.entityId||!e.payload||typeof e.payload!=='object')return e;
  const payload={...(e.payload as Record<string,unknown>)};
  const inline=typeof payload.photo==='string'&&payload.photo&&!payload.photo.startsWith('/api/member-photo?')?photoVersion(payload.photo):null;
  const version=inline??versions[e.entityId];
  if(version)payload.photo=memberPhotoUrl(tenantId,e.entityId,version);else delete payload.photo;
  return {...e,payload};
 });
}
