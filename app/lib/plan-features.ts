import {PLAN_FEATURES,planFeatureSet,planAllows,featuresForPlan,LOWEST_PLAN_FEATURES,type PlanFeature,type PlanFeatureSet} from './plan-flags.ts';

export {PLAN_FEATURES,planFeatureSet,planAllows,featuresForPlan,LOWEST_PLAN_FEATURES};
export type {PlanFeature,PlanFeatureSet};

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true,allBranchReports:true,activityExport:true,prioritySupport:true};

// Reads the club's plan once per call. A missing plan row or a NULL features column
// falls back to the LOWEST plan's set: a licence nobody can read is not a licence for
// everything. Commercial mode off still means everything on - that is a deployment
// running without billing, not a club without a plan.
// The read must run inside the club's scope: tenants and tenant_licenses carry
// row-level security, so an unscoped query returns no row for the runtime role and
// every feature silently falls back to "on". `first(owner)` opens that scope.
export type PlanFeatureSource = 'ok' | 'commercial-off' | 'no-plan' | 'unreadable';

/**
 * A club running on the fail-open path is a thing to know about, not a thing to discover
 * later, so every fallback says so on the server log with a stable marker. What the club
 * sees does not change: the features stay on either way.
 */
function noteFallback(owner:string,source:PlanFeatureSource,plan?:string|null){
 console.warn(`[plan-fallback] owner=${owner} plan=${plan??'none'} source=${source} features=lowest`);
}

export async function clubFeatureAudit(owner:string):Promise<{features:PlanFeatureSet;source:PlanFeatureSource}>{
 if(process.env.GYMOS_COMMERCIAL!=='1')return {features:{...allOn},source:'commercial-off'};
 try{
  const {db}=await import('./database');
  const row=await db.prepare('SELECT l.plan_id AS plan_id, p.features FROM gymos.tenants t JOIN gymos.tenant_licenses l ON l.tenant_id=t.id LEFT JOIN gymos.commercial_plans p ON p.id=l.plan_id WHERE t.storage_key=?').bind(owner).first<{plan_id?:string|null;features?:unknown}>(owner) as {plan_id?:string|null;features?:unknown}|undefined;
  if(row?.features===undefined||row?.features===null){noteFallback(owner,'no-plan',row?.plan_id);return {features:{...LOWEST_PLAN_FEATURES},source:'no-plan'};}
  return {features:planFeatureSet(row.features),source:'ok'};
 }catch{noteFallback(owner,'unreadable');return {features:{...LOWEST_PLAN_FEATURES},source:'unreadable'};}
}

export async function clubFeatureSet(owner:string):Promise<PlanFeatureSet>{
 return (await clubFeatureAudit(owner)).features;
}

export async function clubAllows(owner:string,feature:PlanFeature){return planAllows(await clubFeatureSet(owner),feature);}
