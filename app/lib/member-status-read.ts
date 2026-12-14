import {withScope} from './database.ts';
import {isFirestorePersistence} from './firestore-db.ts';
import {dayAt,type GymState,type Member,type Visit,type Payment,type GymClass} from './domain.ts';
type Invoice=NonNullable<GymState['invoices']>[number];
type Plan=NonNullable<GymState['plans']>[number];
import {membershipPeriod} from './membership-periods.ts';
import {membershipIssue,outstanding} from './extensions.ts';
import {memberCredit} from './member-ledger.ts';
import {receptionPolicy} from './member-console.ts';
import {readPortalOccupancy} from './member-portal-occupancy.ts';
import {portalStatus} from './member-status.ts';

/**
 * The minute poll reads what it answers, and nothing else.
 *
 * `readMemberSpace` loads the whole club: the entire `gym_states` payload (settings,
 * community messages, competitions) plus the member's visits, payments, invoices,
 * training and coaching and the branch's plans, classes and shifts. That is what the
 * minute poll used to pull out of Postgres - the Supabase bill - and trimming the answer
 * afterwards saved nothing. This reads the six values the poll carries, in narrow
 * statements, and returns null the moment anything is not exactly the shape the rules
 * below expect: the caller then answers from the full read, so a doubt costs bytes, never
 * correctness.
 */
const CANONICAL_AT=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
type Row={rows:unknown[]};
type Client={query(sql:string,values?:unknown[]):Promise<Row>};

export async function readMemberStatus(owner:string,memberId:string,branch:string,now:string){
  // Firestore has no narrow read here, and the private credit override is a separate rule
  // with its own consistency checks: both keep the full answer.
  if(isFirestorePersistence())return null;
  if(process.env.GYMOS_PRIVATE_MEMBER_CREDIT==='1'&&new Set((process.env.GYMOS_PRIVATE_MEMBER_CREDIT_OWNERS??'').split(',').filter(Boolean)).has(owner))return null;
  const light=await withScope(owner,async c=>{
    const member=(await c.query("SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='members' AND entity_id=$2 AND branch=$3 LIMIT 1",[owner,memberId,branch])).rows[0] as {payload:Member}|undefined;
    if(!member?.payload||member.payload.archived||member.payload.demo)return null;
    const settings=(await c.query("SELECT payload::jsonb->'settings'->>'timezone' AS timezone,payload::jsonb->'settings'->'reception' AS reception FROM gymos.gym_states WHERE user_id=$1",[owner])).rows[0] as {timezone:string|null;reception:unknown}|undefined;
    if(!settings?.timezone)return null;
    const today=dayAt(now,settings.timezone),period=membershipPeriod(member.payload,today);
    // Quota rules count only the visits of the period the member is in, so only those are read:
    // a visit counts when it names this period, or (when the period has no id) when its day is inside it.
    const periodId=typeof period?.id==='string'&&period.id?period.id:null;
    const visits=period
      ?(await c.query(periodId
        ?"SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='visits' AND branch=$2 AND payload->>'member'=$3 AND payload->>'day'<=$4 AND (payload->>'periodId'=$5 OR (payload->>'day'>=$6 AND payload->>'day'<=$7))"
        :"SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='visits' AND branch=$2 AND payload->>'member'=$3 AND payload->>'day'<=$4 AND payload->>'day'>=$5 AND payload->>'day'<=$6",
        periodId?[owner,branch,memberId,today,periodId,period.start,period.end]:[owner,branch,memberId,today,period.start,period.end])).rows.map(r=>(r as {payload:Visit}).payload)
      :[];
    const [payments,invoices,plans,classes,messages]=await Promise.all([
      c.query("SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='payments' AND branch=$2 AND payload->>'member'=$3",[owner,branch,memberId]),
      c.query("SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='invoices' AND branch=$2 AND payload->>'member'=$3",[owner,branch,memberId]),
      c.query("SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='plans' AND branch=$2",[owner,branch]),
      nextClass(c,owner,memberId,branch,now),
      lastMessages(c,owner,memberId,branch),
    ]);
    if(classes==='irregular')return null;
    const paymentRows=payments.rows.map(r=>(r as {payload:Payment}).payload);
    const invoiceRows=invoices.rows.map(r=>(r as {payload:Invoice}).payload);
    const planRows=plans.rows.map(r=>(r as {payload:Plan}).payload);
    const state={settings:{timezone:settings.timezone,reception:settings.reception??{}},members:[member.payload],visits,payments:paymentRows,invoices:invoiceRows,plans:planRows} as unknown as GymState;
    const policy=receptionPolicy(state);
    const occupancy=await readPortalOccupancy(withScope as never,{owner,branch,now,autoExitMinutes:policy.autoExitMinutes});
    if(occupancy.status!=='ok')return null;
    return portalStatus({seenAt:member.payload.messagesSeenAt,messages,classes:classes?[classes]:[],occupancyAsOf:now,occupancy:occupancy.occupancy,autoExitMinutes:policy.autoExitMinutes,
      membership:{issue:membershipIssue(state,member.payload,today),credit:memberCredit(state,memberId,branch),outstanding:invoiceRows.reduce((sum,i)=>sum+outstanding(state,i),0),plan:planRows.find(p=>p.id===period?.plan&&p.branch===branch)?.name??null}});
  });
  return light;
}

/**
 * The next class the member is booked into, or 'irregular' when a booking's `at` is not in
 * the canonical form the ordering relies on. Only the two fields the answer carries cross.
 */
async function nextClass(c:Client,owner:string,memberId:string,branch:string,now:string){
  const scoped=`owner_id=$1 AND collection='classes' AND branch=$2 AND ((jsonb_typeof(payload->'members')='array' AND payload->'members' ? $3) OR (jsonb_typeof(payload->'waitlist')='array' AND payload->'waitlist' ? $3))`;
  const odd=(await c.query(`SELECT EXISTS(SELECT 1 FROM gymos.gym_entities WHERE ${scoped} AND jsonb_typeof(payload->'at')='string' AND payload->>'at' !~ '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$') AS irregular`,[owner,branch,memberId])).rows[0] as {irregular:boolean};
  if(odd.irregular)return 'irregular' as const;
  const row=(await c.query(`SELECT payload->>'title' AS title,payload->>'at' AS at FROM gymos.gym_entities WHERE ${scoped}
    AND jsonb_typeof(payload->'at')='string' AND (payload->>'at') COLLATE "C" >= $4 COLLATE "C"
    AND COALESCE(payload->>'cancelled','false')<>'true' AND COALESCE(payload->>'demo','false')<>'true'
    ORDER BY (payload->>'at') COLLATE "C" LIMIT 1`,[owner,branch,memberId,now])).rows[0] as GymClass|undefined;
  if(!row)return null;
  if(!CANONICAL_AT.test(String(row.at)))return 'irregular' as const;
  return {title:String(row.title??''),at:String(row.at)};
}

/** The member's last 100 staff-and-member messages, the window the full view also uses. */
async function lastMessages(c:Client,owner:string,memberId:string,branch:string){
  return (await c.query(`SELECT m->>'side' AS side,m->>'at' AS at FROM gymos.gym_states s,
    LATERAL jsonb_array_elements(COALESCE(s.payload::jsonb->'community'->'messages','[]'::jsonb)) WITH ORDINALITY AS t(m,ord)
    WHERE s.user_id=$1 AND m->>'branch'=$2 AND m->>'member'=$3 ORDER BY t.ord DESC LIMIT 100`,[owner,branch,memberId])).rows as {side:string;at:string}[];
}
