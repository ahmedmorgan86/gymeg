import {PLAN_FEATURES,NO_FEATURES,planFeatureSet,planAllows,mergePlanFeatures,featuresForPlan,type PlanFeature,type PlanFeatureSet} from './plan-flags.ts';

export {PLAN_FEATURES,NO_FEATURES,planFeatureSet,planAllows,mergePlanFeatures,featuresForPlan};
export type {PlanFeature,PlanFeatureSet};

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true,allBranchReports:true,activityExport:true,customPermissions:true};

// Reads the club's plan once per call. Commercial mode off keeps everything on, so legacy clubs
// from before commercial mode are untouched. A plan row that is missing or NULL, and a read that
// failed, are NOT the same thing as that switch: nobody can name what those clubs bought, so they
// are entitled to nothing until the row can be read. Failing open there handed every feature to
// every custom, legacy and platform-owner club - including the two live ones (22 December 2026).
// The read must run inside the club's scope: tenants and tenant_licenses carry
// row-level security, so an unscoped query returns no row for the runtime role and
// every feature silently falls back to "on". `first(owner)` opens that scope.
export type PlanFeatureSource = 'ok' | 'commercial-off' | 'no-plan' | 'unreadable';

/**
 * A club whose plan cannot be read is a thing to know about, not a thing to discover
 * later, so every fallback says so on the server log with a stable marker. What the club
 * sees is the same either way: nothing is granted until the plan can be read.
 */
function noteFallback(owner:string,source:PlanFeatureSource){
 console.warn(`[plan-fallback] owner=${owner} source=${source} features=all-off`);
}

export async function clubFeatureAudit(owner:string):Promise<{features:PlanFeatureSet;source:PlanFeatureSource}>{
 if(process.env.GYMOS_COMMERCIAL!=='1')return {features:{...allOn},source:'commercial-off'};
 try{
  const {db}=await import('./database');
  const row=await db.prepare('SELECT p.features FROM gymos.tenants t JOIN gymos.tenant_licenses l ON l.tenant_id=t.id LEFT JOIN gymos.commercial_plans p ON p.id=l.plan_id WHERE t.storage_key=?').bind(owner).first<{features?:unknown}>(owner) as {features?:unknown}|undefined;
  if(row?.features===undefined||row?.features===null){noteFallback(owner,'no-plan');return {features:{...NO_FEATURES},source:'no-plan'};}
  return {features:planFeatureSet(row.features),source:'ok'};
 }catch{noteFallback(owner,'unreadable');return {features:{...NO_FEATURES},source:'unreadable'};}
}

export async function clubFeatureSet(owner:string):Promise<PlanFeatureSet>{
 return (await clubFeatureAudit(owner)).features;
}

export async function clubAllows(owner:string,feature:PlanFeature){return planAllows(await clubFeatureSet(owner),feature);}
