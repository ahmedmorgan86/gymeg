import type {GymState} from './domain';
import {paymentBreakdown} from './member-ledger.ts';

// One definition of "what the club collected in a period", so the number on the home
// dashboard and the number in the reports cannot disagree. The home card used to sum
// member payments only while the reports summed members, coaching, advance balance and
// net shop sales: on Morgan Club in December that was 3,901 against 33,701 for the same
// month, with 29,800 of shop sales invisible on the card.
export type Collections={membership:number;coaching:number;advance:number;shop:number;total:number};

export type CollectionsScope={branch?:string;members?:Set<string>};

export function collectionsIn(state:GymState,inside:(day:string)=>boolean,shopDay:(at:string)=>string,scope?:CollectionsScope):Collections{
  let membership=0,coaching=0,advance=0,shop=0;
  for(const p of state.payments){if(p.voided||!inside(p.day))continue;if(scope?.branch&&p.branch!==scope.branch)continue;if(scope?.members&&!scope.members.has(p.member))continue;const split=paymentBreakdown(state,p);membership+=split.membership;coaching+=split.coaching;advance+=split.credit;}
  for(const sale of state.shopSales??[]){
    if(sale.voided)continue;if(scope?.branch&&sale.branch!==scope.branch)continue;
    if(inside(shopDay(sale.at)))shop+=sale.total;
    for(const r of sale.returns??[])if(inside(shopDay(r.at)))shop-=r.quantity*sale.lines[r.line].price;
  }
  return {membership,coaching,advance,shop,total:membership+coaching+advance+shop};
}
