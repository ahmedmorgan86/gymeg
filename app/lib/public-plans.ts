import {getPool} from './database.ts';
import {cataloguePrices} from './plan-catalogue.ts';
import {planArabicName} from './plan-label.ts';

export type PlanFeature='sms'|'pulse'|'whatsappAutomation'|'gates';
export type PublicPlan={id:string;name:string;nameAr:string;currency:string;monthlyMinor:number;annualMinor:number;extraBranchMinor:number;limits:{branches:number;members:number;staff:number};features:Record<PlanFeature,boolean>};

// The Arabic page names a plan in Arabic, the way his kit draws it (الأساسية / القياسية / الاحترافية);
// the catalogue stores one name per plan, so the Arabic name is kept beside it here, from the one
// mapping every Arabic surface reads (plan-label.ts).
const arabicPlanName=planArabicName;

const count=(value:unknown)=>{const number=Number(value);return Number.isFinite(number)&&number>0?Math.floor(number):0;};

// The page reads the published catalogue so the owner's edits show up without a deploy.
// These are used only when the catalogue cannot be read, so a database hiccup never
// breaks the page and never advertises a price the owner did not publish.
export const fallbackPlans:PublicPlan[]=[
 {id:'basic',name:'Basic',nameAr:'الأساسية',currency:'EGP',monthlyMinor:cataloguePrices.basic.monthlyMinor,annualMinor:cataloguePrices.basic.annualMinor,extraBranchMinor:cataloguePrices.basic.extraBranchMinor,limits:{branches:1,members:150,staff:5},features:{sms:true,pulse:false,whatsappAutomation:false,gates:false}},
 {id:'standard',name:'Standard',nameAr:'القياسية',currency:'EGP',monthlyMinor:cataloguePrices.standard.monthlyMinor,annualMinor:cataloguePrices.standard.annualMinor,extraBranchMinor:cataloguePrices.standard.extraBranchMinor,limits:{branches:2,members:500,staff:20},features:{sms:true,pulse:true,whatsappAutomation:true,gates:true}},
 {id:'pro',name:'Pro',nameAr:'الاحترافية',currency:'EGP',monthlyMinor:cataloguePrices.pro.monthlyMinor,annualMinor:cataloguePrices.pro.annualMinor,extraBranchMinor:cataloguePrices.pro.extraBranchMinor,limits:{branches:100,members:10000,staff:1000},features:{sms:true,pulse:true,whatsappAutomation:true,gates:true}},
];

export async function publishedPlans():Promise<PublicPlan[]>{
 try{
  const {rows}=await getPool().query("SELECT id,name,currency,monthly_minor,annual_minor,extra_branch_minor,limits,features FROM gymos.commercial_plans WHERE published AND id IN('basic','standard','pro') ORDER BY monthly_minor");
  const plans=rows.map((row:Record<string,unknown>)=>{const limits=(row.limits??{}) as Record<string,unknown>;const features=(row.features??{}) as Record<string,unknown>;return {id:String(row.id),name:String(row.name),nameAr:arabicPlanName(String(row.id),String(row.name)),currency:String(row.currency??'EGP'),monthlyMinor:count(row.monthly_minor),annualMinor:count(row.annual_minor),extraBranchMinor:count(row.extra_branch_minor),limits:{branches:count(limits.branches),members:count(limits.members),staff:count(limits.staff)},features:{sms:features.sms===true,pulse:features.pulse===true,whatsappAutomation:features.whatsappAutomation===true,gates:features.gates===true}};});
  if(plans.length===3)return plans;
  // The catalogue read but did not hold the three published plans, so the numbers on
  // the page are the ones written in this file. Say so: a fallback that runs quietly
  // is how a stale price reaches a visitor.
  console.warn('pricing_fallback_used',{reason:'incomplete-catalogue',plans:plans.length});
  return fallbackPlans;
 }catch(error){console.warn('pricing_fallback_used',{reason:'read-failed',error:error instanceof Error?error.message:'unknown'});return fallbackPlans;}
}
