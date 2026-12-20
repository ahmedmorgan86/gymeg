import type {GymState} from './domain';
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
  const collected=s.payments.filter(p=>p.branch===b.id&&!p.voided&&p.day===today).reduce((sum,p)=>sum+p.minor,0);
  return {id:b.id,name:b.name,members:members.length,active,expiring,dues,collected};
 });
}

export function branchTotalsSum(rows:BranchTotals[]){
 return rows.reduce((sum,r)=>({members:sum.members+r.members,active:sum.active+r.active,expiring:sum.expiring+r.expiring,dues:sum.dues+r.dues,collected:sum.collected+r.collected}),{members:0,active:0,expiring:0,dues:0,collected:0});
}
