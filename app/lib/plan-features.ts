import {PLAN_FEATURES,planFeatureSet,planAllows,featuresForPlan,type PlanFeature,type PlanFeatureSet} from './plan-flags.ts';

export {PLAN_FEATURES,planFeatureSet,planAllows,featuresForPlan};
export type {PlanFeature,PlanFeatureSet};

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true};

// Reads the club's plan once per call. Commercial mode off, an unreadable row or a
// missing plan all fall back to "everything on", so an entitlement lookup can never
// switch a working club off.
// The read must run inside the club's scope: tenants and tenant_licenses carry
// row-level security, so an unscoped query returns no row for the runtime role and
// every feature silently falls back to "on". `first(owner)` opens that scope.
export async function clubFeatureSet(owner:string):Promise<PlanFeatureSet>{
 if(process.env.GYMOS_COMMERCIAL!=='1')return {...allOn};
 try{
  const {db}=await import('./database');
  const row=await db.prepare('SELECT p.features FROM gymos.tenants t JOIN gymos.tenant_licenses l ON l.tenant_id=t.id LEFT JOIN gymos.commercial_plans p ON p.id=l.plan_id WHERE t.storage_key=?').bind(owner).first<{features?:unknown}>(owner) as {features?:unknown}|undefined;
  return planFeatureSet(row?.features);
 }catch{return {...allOn};}
}

export async function clubAllows(owner:string,feature:PlanFeature){return planAllows(await clubFeatureSet(owner),feature);}
