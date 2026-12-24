export type Role='owner'|'manager'|'reception'|'coach';
import {coachAllowedOp} from './coach-scope.ts';
export function permitted(role:Role,_type:string){if(role==='coach')return coachAllowedOp(_type);if(['demo.complete','design.save','card.restore','backup.restore','reception.settings','reception.permissions','payment.gateway.save','visit.delete'].includes(_type))return role==='owner';return role==='owner'||role==='manager';}
/** Who the Operations dues tab serves. The dues endpoint refuses everyone else, so the console asks
 *  this before it draws a collect button: a button that opens a tab which answers 403 is worse than
 *  no button. A reception account granted invoice.pay opens the tab and collects: the desk standing
 *  in front of the members is the one that takes the money, and receptionPermitted() already granted
 *  it invoice.pay (24 December 2026). Everyone else keeps the owner/manager rule. */
export function duesTabVisible(role:Role,grants:string[]=[]){return role==='owner'||role==='manager'||(role==='reception'&&grants.includes('invoice.pay'));}
/** What the Operations page is for, in grants: the tabs it carries are the reception desk's own
 *  work. `canOpenPage` and the tabs themselves must ask the same question the API asks, or the
 *  screen shows a collect button that lands on a page it will not open (24 December 2026).
 *  payment.add is here because the API accepts it: a reception granted it can record a payment,
 *  so the page that records it must open. */
export const OPERATIONS_GRANTS=['member.freeze','member.unfreeze','invoice.pay','payment.add','visit.add','visit.scan','visit.exit','visit.discard','period.cancel','class.book','class.cancel'] as const;
export function operationsPageVisible(role:Role,grants:string[]=[]){
  if(role==='owner'||role==='manager')return true;
  if(role!=='reception')return false;
  return grants.some(g=>(OPERATIONS_GRANTS as readonly string[]).includes(g));
}
export function fullAdministration(role:Role,scope:string[]|null,branches:string[]){return role==='owner'||(role==='manager'&&Array.isArray(scope)&&branches.every(id=>scope.includes(id)));}

export function receptionPermitted(role:Role,type:string,grants:string[]=[]){return permitted(role,type)||role==='manager'&&['card.restore','backup.restore'].includes(type)&&grants.includes(type)||role==='reception'&&['member.register','member.details','visit.add','visit.scan','visit.exit','visit.discard','payment.add','invoice.pay','card.replace','card.serial','member.freeze','member.unfreeze','class.book','class.cancel','device.check','period.cancel'].includes(type)&&grants.includes(type)
 // A kept scan still unrecorded after a day is raised by the device that kept it, and that device
 // could only keep it because it holds visit.scan: the alert follows the scan, not a grant the
 // desk may never have been given.
 ||role==='reception'&&type==='visit.unresolved'&&grants.includes('visit.scan');}

/** Legacy (non-commercial) gym_access.branches boundary. null means every branch, so a malformed non-owner grant must never become null: anything that is not an array of strings fails closed to an empty scope. Owners keep unrestricted (null) unless they carry a valid array. */
export function legacyBranchScope(raw:unknown,role:Role):string[]|null{let value:unknown=raw;if(typeof raw==='string'){try{value=JSON.parse(raw);}catch{value=undefined;}}if(Array.isArray(value)&&value.every(x=>typeof x==='string'))return value as string[];return role==='owner'?null:[];}
