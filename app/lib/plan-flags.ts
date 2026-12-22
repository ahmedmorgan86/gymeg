// Pure plan feature flags. No database import, so client components can read a
// club's plan without pulling the server pool into the browser bundle.
export type PlanFeature='pulse'|'whatsappAutomation'|'gates'|'sms'|'allBranchReports'|'activityExport'|'prioritySupport';
export const PLAN_FEATURES:PlanFeature[]=['pulse','whatsappAutomation','gates','sms','allBranchReports','activityExport','prioritySupport'];
export type PlanFeatureSet=Record<PlanFeature,boolean>;

const allOn:PlanFeatureSet={pulse:true,whatsappAutomation:true,gates:true,sms:true,allBranchReports:true,activityExport:true,prioritySupport:true};

// The other end: a club whose plan cannot be read is entitled to nothing until it can be read.
// An entitlement lookup that fails open hands every feature to a licence nobody can name.
export const NO_FEATURES:PlanFeatureSet={pulse:false,whatsappAutomation:false,gates:false,sms:false,allBranchReports:false,activityExport:false,prioritySupport:false};

// A feature is on only when the plan says true. Anything else - an empty block, a string, null, a
// value that is not a boolean, a row that could not be read - is off, because a feature nobody
// granted is not a feature the club bought. This used to start from all-on, so `{}` and
// `{sms:'yes'}` both returned the whole matrix (measured 22 December 2026), which is the same
// fail-open the audit path had, one level down.
export function planFeatureSet(value:unknown):PlanFeatureSet{
 const out={...NO_FEATURES};
 if(!value||typeof value!=='object'||Array.isArray(value))return out;
 const source=value as Record<string,unknown>;
 for(const key of PLAN_FEATURES)if(source[key]===true)out[key]=true;
 return out;
}

export function planAllows(set:PlanFeatureSet,feature:PlanFeature){return set[feature]!==false;}

// A plan editor that sends only the keys it shows must not change the ones it does not show: the
// submitted block starts from all-on, so writing it straight to the row turns every unshown feature
// back on (the three Pro differences were erased this way on the first save of Basic or Standard).
// Keys the caller sent are taken as given; every other key keeps the stored value, and a plan with
// nothing stored keeps the all-on default it had before.
export function mergePlanFeatures(stored:PlanFeatureSet|null,submitted:PlanFeatureSet,sent:Iterable<string>):PlanFeatureSet{
 const sentKeys=new Set(sent);
 const out={...submitted};
 if(stored)for(const key of PLAN_FEATURES)if(!sentKeys.has(key))out[key]=stored[key];
 return out;
}

export function featuresForPlan(plan:{features?:unknown}|null|undefined){return planFeatureSet(plan?.features);}
