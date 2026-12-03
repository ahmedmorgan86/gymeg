export type PlanFeature='pulse'|'whatsappAutomation'|'gates'|'sms';
export const PLAN_FEATURES:PlanFeature[]=['pulse','whatsappAutomation','gates','sms'];
export type PlanFeatureSet=Record<PlanFeature,boolean>;

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true};

// A plan that declares no features block restricts nothing: every existing licence
// keeps everything it has today. Only an explicit false on a plan takes a feature
// away from the clubs on that plan.
export function planFeatureSet(value:unknown):PlanFeatureSet{
 const out={...allOn};
 if(!value||typeof value!=='object'||Array.isArray(value))return out;
 const source=value as Record<string,unknown>;
 for(const key of PLAN_FEATURES)if(typeof source[key]==='boolean')out[key]=source[key] as boolean;
 return out;
}

export function planAllows(set:PlanFeatureSet,feature:PlanFeature){return set[feature]!==false;}

export function featuresForPlan(plan:{features?:unknown}|null|undefined){return planFeatureSet(plan?.features);}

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
