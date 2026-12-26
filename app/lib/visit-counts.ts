// The three numbers the home needs from visits, counted in the database instead of shipped in the
// packet. The packet omits `visits` for a lazy client (workspace-packet.ts), so every screen that
// counted them locally showed a number it had no right to: the month ring read 0 against last
// month's 0, and the board's share read 0%.
//
// presentCount follows the same rule as presentMemberIds: an open visit that has not passed the
// club's auto-exit window, one per member, demo and archived members out.
import {boundedRead} from './bounded-read.ts';
import type {Scope} from './member-console-source.ts';

export type VisitCounts={presentCount:number;monthVisits:number;prevMonthVisits:number};

const DAY=/^\d{4}-\d\d-\d\d$/;
const monthStart=(day:string,offset:number)=>{const [y,m]=day.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+offset,1));return d.toISOString().slice(0,10);};

export async function readVisitCounts(scope:Scope,q:{owner:string;branch:string;today:string;autoExitMinutes:number}):Promise<VisitCounts>{
  if(!q.branch||q.branch.length>200||!DAY.test(q.today))throw new RangeError('invalid');
  const minutes=Number.isInteger(q.autoExitMinutes)&&q.autoExitMinutes>0?q.autoExitMinutes:120;
  const thisMonth=monthStart(q.today,0),nextMonth=monthStart(q.today,1),prevMonth=monthStart(q.today,-1);
  return scope(q.owner,c=>boundedRead(c,q.owner,'counts\u0000'+q.branch+'\u0000'+q.today,async()=>{
    // One row per member, so a member who scanned twice is still one person inside.
    const present=await c.query(
      `SELECT count(DISTINCT v.payload->>'member')::int AS n
         FROM gymos.gym_entities v
         JOIN gymos.gym_entities m ON m.owner_id=v.owner_id AND m.collection='members' AND m.entity_id=v.payload->>'member'
        WHERE v.owner_id=$1 AND v.collection='visits' AND v.branch=$2 AND v.demand_visit_day=$3
          AND (v.payload->>'leftAt') IS NULL
          AND (v.payload->>'at')::timestamptz >= now() - make_interval(mins => $4::int)
          AND COALESCE((m.payload->>'archived')::boolean,false)=false
          AND COALESCE((m.payload->>'demo')::boolean,false)=false`,[q.owner,q.branch,q.today,minutes]);
    const month=await c.query(
      `SELECT count(*) FILTER (WHERE v.demand_visit_day >= $3 AND v.demand_visit_day < $4)::int AS this_month,
              count(*) FILTER (WHERE v.demand_visit_day >= $5 AND v.demand_visit_day < $3)::int AS prev_month
         FROM gymos.gym_entities v
        WHERE v.owner_id=$1 AND v.collection='visits' AND v.branch=$2
          AND v.demand_visit_day >= $5 AND v.demand_visit_day < $4`,[q.owner,q.branch,thisMonth,nextMonth,prevMonth]);
    // The driver hands rows back typed as {}, so each row is cast to the shape its query selects.
    // Casting the row keeps the client and the function fully typed; nothing here is any.
    const presentRow=present.rows[0] as {n:number}|undefined;
    const monthRow=month.rows[0] as {this_month:number;prev_month:number}|undefined;
    return {
      presentCount:Number(presentRow?.n??0),
      monthVisits:Number(monthRow?.this_month??0),
      prevMonthVisits:Number(monthRow?.prev_month??0),
    };
  }));
}
