import {createHash} from 'node:crypto';
import {clubLogoUrl} from './club-logo.ts';
import {clubLogoVersion} from './club-logo-server.ts';
import {licenseState} from './licensing.ts';
import {fullAdministration} from './access.ts';
import {coachLink,coachScope} from './coach-scope.ts';
import type {GymState} from './domain.ts';
import {collections} from './entity-state.ts';
import type {SliceQuery} from './workspace-slice.ts';
import type {Context} from './server-workspace';
/** Collections the packet may leave out on demand - visits only, because the home can page them.
 *  Payments and invoices are never omitted here; they are withheld from a role that may not see
 *  money at all, by moneyVisible() below. Two different decisions: this one is about size, that one
 *  is about privacy. */
/** The one rule for who may see money at all. The packet uses it to decide what to strip, and the
 *  console uses the same function to decide whether to render a figure - so there is exactly one
 *  copy of the rule and the screen cannot promise what the server refuses. */
export const MONEY_GRANTS=['payment.add','invoice.pay','member.register'] as const;
export function moneyVisible(role:string,grants:readonly string[]=[]):boolean{
  if(role==='coach')return false;
  if(role==='reception')return grants.some(g=>MONEY_GRANTS.includes(g as (typeof MONEY_GRANTS)[number]));
  return true;
}
export const OMITTABLE=['visits'] as const;
export type PacketOmit=readonly (typeof OMITTABLE)[number][];
/** Default ON (GYMOS_PACKET_OMIT_VISITS=0 turns it off). A packet omits visits only when the server env is on AND the request carries the lazy-client header; a client that does not send the header still gets the full packet. */
export function packetOmit(request:Request|undefined,env:Record<string,string|undefined>=process.env):PacketOmit{return env.GYMOS_PACKET_OMIT_VISITS!=='0'&&request?.headers.get('x-gymos-lazy')==='1'?['visits']:[];}
/** The single omission decision: only allowlisted collections, deduplicated. Unknown names are dropped (never omitted), so a typo can only keep data. */
export const effectiveOmit=(omit:readonly string[]|undefined):PacketOmit=>OMITTABLE.filter(c=>omit?.includes(c));
export function packet(current:{state:GymState;revision:number},ctx:Context,photoVersions?:Record<string,string>,omitIn:readonly string[]=[]){const omit=effectiveOmit(omitIn);const state=structuredClone(current.state);
 // The logo's bytes never travel: the packet carries a version and the image loads once. A read
 // that still holds the stored logo (a write's own state, a legacy club, a fallback full read)
 // gets its version computed here, so a save answers with the same shape as a read.
 if(state.settings){
  const known=(state.settings as {logoVersion?:string|null}).logoVersion??null;
  const version=known??clubLogoVersion(state.settings.logo);
  const url=clubLogoUrl(version);
  if(url){state.settings.logo=url;(state.settings as {logoVersion?:string|null}).logoVersion=version;}
 }
if(ctx.branches){state.branches=state.branches.filter(b=>ctx.branches!.includes(b.id));for(const key of ['shifts','coaches','coachOffers','coaching','coachPayouts','cashClosures','suppliers','announcements','products','stockLots','shopSales','members','visits','payments','classes','pulse','events','plans','promotions','invoices','followUps','programs','trainingAssignments','trainingSessions'] as const){state[key]=(state[key]??[]).filter(row=>ctx.branches!.includes(row.branch)) as never;}}if(ctx.role==='coach'){const coachId=coachLink(state,ctx.user.userId),scope=coachId?coachScope(state,coachId):null,memberIds=scope?.memberIds??new Set<string>();state.members=state.members.filter(m=>memberIds.has(m.id));state.trainingAssignments=(state.trainingAssignments??[]).filter(a=>memberIds.has(a.member));const keepAssignments=new Set((state.trainingAssignments??[]).map(a=>a.id));state.trainingSessions=(state.trainingSessions??[]).filter(x=>keepAssignments.has(x.assignment));state.classes=state.classes.filter(c=>Boolean(scope?.classIds.has(c.id)));for(const gymClass of state.classes)delete gymClass.charges;state.coaching=(state.coaching??[]).filter(x=>x.coach===coachId);state.coaches=(state.coaches??[]).filter(c=>c.id===coachId);state.coachOffers=[];state.coachPayouts=[];state.cashClosures=[];state.suppliers=[];state.products=[];state.stockLots=[];state.shopSales=[];state.pulse=[];state.events=[];state.followUps=[];state.payments=[];state.invoices=[];state.plans=[];state.promotions=[];state.visits=[];state.shifts=[];state.announcements=[];delete state.community;delete state.competitions;delete state.hr;delete state.engagement;delete state.manualWhatsApp;delete state.financeBook;delete state.settings.receptionGrants;delete state.settings.paymentGateway;delete state.settings.coachLinks;}if(state.community){if(ctx.role==='reception')delete state.community;else if(ctx.branches){state.community.posts=state.community.posts.filter(x=>ctx.branches!.includes(x.branch));state.community.messages=state.community.messages.filter(x=>ctx.branches!.includes(x.branch));}}if(state.competitions){if(ctx.role==='reception')delete state.competitions;else if(ctx.branches){state.competitions.events=state.competitions.events.filter(x=>ctx.branches!.includes(x.branch));state.competitions.results=state.competitions.results.filter(x=>ctx.branches!.includes(x.branch));}}if(state.hr){if(ctx.role==='reception')delete state.hr;else if(ctx.branches)for(const key of ['employees','attendance','leaves','adjustments','payroll'] as const)state.hr[key]=state.hr[key].filter(x=>ctx.branches!.includes(x.branch)) as never;}if(state.manualWhatsApp){if(ctx.role==='reception')delete state.manualWhatsApp;else if(ctx.branches)state.manualWhatsApp=state.manualWhatsApp.filter(x=>ctx.branches!.includes(x.branch));}if(state.financeBook){if(ctx.role==='reception')delete state.financeBook;else if(ctx.branches)for(const key of ['expenses','purchases','supplierPayments','shifts','movements'] as const)state.financeBook[key]=state.financeBook[key].filter(x=>ctx.branches!.includes(x.branch)) as never;}if(state.engagement){if(ctx.role==='reception')delete state.engagement;else if(ctx.branches)for(const key of ['consents','sms','tickets','devices','deviceEvents'] as const)state.engagement[key]=state.engagement[key].filter(x=>ctx.branches!.includes(x.branch)) as never;}if(ctx.role==='reception'){const grants=state.settings.receptionGrants?.[ctx.user.userId]??[];state.settings.receptionGrants={[ctx.user.userId]:grants};for(const c of state.classes)delete c.charges;for(const m of state.members){delete m.health;delete m.vitals;delete m.measurements;}state.coaches=[];state.coachOffers=[];state.coaching=[];state.coachPayouts=[];state.cashClosures=[];state.suppliers=[];state.products=[];state.stockLots=[];state.shopSales=[];if(!moneyVisible('reception',grants)){state.payments=[];state.invoices=[];}if(!grants.includes('member.register'))state.plans=[];state.promotions=[];state.pulse=[];state.events=[];state.followUps=[];}if(state.settings.paymentGateway&&ctx.role!=='owner')delete state.settings.paymentGateway;if(state.settings.paymentGateway){const gw=state.settings.paymentGateway;const hasPaymobSecret=Boolean(gw.paymobSecretKeyEnc);const hasPaymobHmac=Boolean(gw.paymobHmacSecretEnc);delete gw.paymobSecretKeyEnc;delete gw.paymobHmacSecretEnc;gw.hasPaymobSecret=hasPaymobSecret;gw.hasPaymobHmac=hasPaymobHmac;}for(const member of state.members){const version=member.photo?createHash("sha256").update(member.photo).digest("hex").slice(0,16):photoVersions?.[member.id];if(version)member.photo="/api/member-photo?owner="+encodeURIComponent(ctx.tenantId)+"&id="+encodeURIComponent(member.id)+"&v="+version;}for(const product of state.products??[])if(product.photo)product.photo='/api/product-photo?owner='+encodeURIComponent(ctx.tenantId)+'&id='+encodeURIComponent(product.id)+'&v='+createHash('sha256').update(product.photo).digest('hex').slice(0,16);if(omit.includes('visits'))state.visits=[];state.receipts=[];/* The activity log pages /api/activity; the client never reads state.events, so it is not shipped (or read). */state.events=[];return{clubName:('name' in ctx&&typeof ctx.name==='string'&&ctx.name.trim())||state.settings.name,platformOwnerAccess:'platformOwnerAccess' in ctx&&ctx.platformOwnerAccess===true,support:ctx.support,serverNow:Date.now(),admin:fullAdministration(ctx.role,ctx.branches,current.state.branches.map(b=>b.id)),state,revision:current.revision,user:{id:ctx.user.userId,name:ctx.user.displayName},owner:ctx.tenantId,legacyOwner:ctx.owner!==ctx.tenantId&&!ctx.owner.startsWith('tenant:')?ctx.owner:undefined,license:ctx.license?{...ctx.license,...licenseState(ctx.license)}:null,role:ctx.role,...(omit.length?{omitted:[...omit]}:{})};}

const BRANCH_SCOPED=['shifts','coaches','coachOffers','coaching','coachPayouts','cashClosures','suppliers','announcements','products','stockLots','shopSales','members','visits','payments','classes','pulse','plans','invoices','followUps','programs','trainingAssignments','trainingSessions'] as const;
const RECEPTION_BLANK=['coaches','coachOffers','coaching','coachPayouts','cashClosures','suppliers','products','stockLots','shopSales','followUps','pulse'];
/**
 * The entity collections packet() will actually ship for this caller, scoped to
 * their branches. Collections packet() blanks (events, receipts, and for
 * reception the finance/coaching/stock ones) are never read.
 */
export function packetQueries(ctx:Pick<Context,'role'|'branches'|'user'>,settings:GymState['settings'],omit:readonly string[]=[]):SliceQuery[]{
  const grants=settings.receptionGrants?.[ctx.user.userId]??[];
  const skip=new Set<string>(['events','receipts',...effectiveOmit(omit)]); // `omit` is explicit: the default stays the role-gate oracle every consumer route checks
  if(ctx.role==='coach'){
    const allowed=new Set(['members','classes','coaches','coaching','programs','trainingAssignments','trainingSessions']);
    for(const c of collections)if(!allowed.has(c))skip.add(c);
  }
  if(ctx.role==='reception'){
    for(const c of RECEPTION_BLANK)skip.add(c);
    if(!grants.some(g=>['payment.add','invoice.pay','member.register'].includes(g))){skip.add('payments');skip.add('invoices');}
    if(!grants.includes('member.register'))skip.add('plans');
  }
  const wanted=collections.filter(c=>!skip.has(c));
  const scoped=wanted.filter(c=>(BRANCH_SCOPED as readonly string[]).includes(c)),other=wanted.filter(c=>!(BRANCH_SCOPED as readonly string[]).includes(c));
  return[...(scoped.length?[{collections:scoped,branches:ctx.branches??null}]:[]),...(other.length?[{collections:other}]:[])];
}

/** Metadata (settings, engagement, community, hr, finance book, ...) for a delta `metadata.update` event, filtered exactly like the packet: same role and branch rules, payment-gateway secrets stripped. Collections are never part of it. Anything that fails to filter sends nothing (the client then takes the next snapshot). */
export function deltaMetadata(metadata:unknown,ctx:Context):Record<string,unknown>{
  if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))return{};
  const meta=structuredClone(metadata) as Record<string,unknown>;
  try{
    const state:Record<string,unknown>={...meta};for(const c of collections)if(!(c in state))state[c]=[];
    const filtered=packet({state:state as unknown as GymState,revision:0},ctx).state as unknown as Record<string,unknown>;
    const out:Record<string,unknown>={};
    for(const key of Object.keys(meta)){if((collections as readonly string[]).includes(key)||!(key in filtered))continue;out[key]=filtered[key];}
    return out;
  }catch{return{};}
}
