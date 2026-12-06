import type {GymState} from './domain';
import {membershipIssue,outstanding} from './extensions.ts';

export type BranchTotals={id:string;name:string;members:number;active:number;expiring:number;dues:number;collected:number};

/** Per-branch numbers for the consolidated view: the same rules the branch screens use,
 *  so the summary never disagrees with a branch when you open it. */
export function branchTotals(s:GymState,today:string):BranchTotals[]{
 const soon=(d:string)=>{const limit=new Date(today+'T00:00:00Z');limit.setUTCDate(limit.getUTCDate()+7);return d<=limit.toISOString().slice(0,10);};
 return s.branches.map(b=>{
  const members=s.members.filter(m=>m.branch===b.id&&!m.archived&&!m.demo);
  const active=members.filter(m=>membershipIssue(s,m,today)===null).length;
  const expiring=members.filter(m=>!m.awaitingSubscription&&m.expires>today&&soon(m.expires)).length;
  const invoices=(s.invoices??[]).filter(i=>i.branch===b.id&&!i.voided);
  const dues=invoices.reduce((sum,i)=>sum+outstanding(s,i),0);
  const collected=s.payments.filter(p=>p.branch===b.id&&!p.voided&&p.day===today).reduce((sum,p)=>sum+p.minor,0);
  return {id:b.id,name:b.name,members:members.length,active,expiring,dues,collected};
 });
}

export function branchTotalsSum(rows:BranchTotals[]){
 return rows.reduce((sum,r)=>({members:sum.members+r.members,active:sum.active+r.active,expiring:sum.expiring+r.expiring,dues:sum.dues+r.dues,collected:sum.collected+r.collected}),{members:0,active:0,expiring:0,dues:0,collected:0});
}
