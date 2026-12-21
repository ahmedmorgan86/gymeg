import type {GymState} from './domain';
import {dayAt} from './domain';
import {collectionsIn} from './collections.ts';
import {membershipIssue} from './extensions.ts';
import {branchMembers,expiringSoonMembers,outstandingForScope,REAL_SCOPE} from './member-scope.ts';

export type BranchTotals={id:string;name:string;members:number;active:number;expiring:number;dues:number;collected:number};

/** Per-branch numbers for the consolidated view, all in the real-member scope
 *  (demo and archived excluded — see member-scope.ts), so the summary agrees
 *  with the branch screens and its label says which scope it means. */
export function branchTotals(s:GymState,today:string):BranchTotals[]{
 return s.branches.map(b=>{
  const members=branchMembers(s,b.id,REAL_SCOPE);
  const active=members.filter(m=>membershipIssue(s,m,today)===null).length;
  const expiring=expiringSoonMembers(s,members,today).length;
  const dues=outstandingForScope(s,{...REAL_SCOPE,branch:b.id});
  // The money agrees with the count: the members listed are the real-member scope, so their
  // payments are what counts here - demo and archived members are not in the list and their
  // payments are not in the total. The number itself comes from the same helper the home card
  // and the reports use, so "collected" cannot mean three different things.
  const collected=collectionsIn(s,d=>d===today,at=>dayAt(at,s.settings.timezone),{branch:b.id,members:new Set(members.map(m=>m.id))}).total;
  return {id:b.id,name:b.name,members:members.length,active,expiring,dues,collected};
 });
}

export function branchTotalsSum(rows:BranchTotals[]){
 return rows.reduce((sum,r)=>({members:sum.members+r.members,active:sum.active+r.active,expiring:sum.expiring+r.expiring,dues:sum.dues+r.dues,collected:sum.collected+r.collected}),{members:0,active:0,expiring:0,dues:0,collected:0});
}
