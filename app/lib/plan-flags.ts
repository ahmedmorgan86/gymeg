// Pure plan feature flags. No database import, so client components can read a
// club's plan without pulling the server pool into the browser bundle.
export type PlanFeature='pulse'|'whatsappAutomation'|'gates'|'sms'|'allBranchReports'|'activityExport'|'prioritySupport';
export const PLAN_FEATURES:PlanFeature[]=['pulse','whatsappAutomation','gates','sms','allBranchReports','activityExport','prioritySupport'];
export type PlanFeatureSet=Record<PlanFeature,boolean>;

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true,allBranchReports:true,activityExport:true,prioritySupport:true};

// The lowest published plan (basic): messaging and SMS stay, the premium modules do not.
// A licence with no readable plan gets this, not everything - a missing row used to mean
// "all features on", which is how a club on a NULL-features plan got Pulse, automated
// WhatsApp and gates for free.
export const LOWEST_PLAN_FEATURES:PlanFeatureSet={pulse:false,whatsappAutomation:false,gates:false,sms:true,allBranchReports:false,activityExport:false,prioritySupport:false};

// A plan that declares no features block restricts nothing: every existing licence
// keeps everything it has today. Only an explicit false on a plan takes a feature
// away from the clubs on that plan.
export function planFeatureSet(value:unknown):PlanFeatureSet{
 // No features block at all is not "everything": it is a plan whose intent was never
 // written down, and the safe reading of that is the lowest plan.
 if(!value||typeof value!=='object'||Array.isArray(value))return {...LOWEST_PLAN_FEATURES};
 const out={...allOn};
 const source=value as Record<string,unknown>;
 for(const key of PLAN_FEATURES)if(typeof source[key]==='boolean')out[key]=source[key] as boolean;
 return out;
}

export function planAllows(set:PlanFeatureSet,feature:PlanFeature){return set[feature]!==false;}

export function featuresForPlan(plan:{features?:unknown}|null|undefined){return planFeatureSet(plan?.features);}
