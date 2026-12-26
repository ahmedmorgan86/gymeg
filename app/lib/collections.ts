import type {GymState} from './domain.ts';
import {paymentBreakdown} from './member-ledger.ts';

// One definition of "what the club collected in a period", so the number on the home
// dashboard and the number in the reports cannot disagree. The home card used to sum
// member payments only while the reports summed members, coaching, advance balance and
// net shop sales: on Morgan Club in December that was 3,901 against 33,701 for the same
// month, with 29,800 of shop sales invisible on the card.
export type Collections={membership:number;coaching:number;advance:number;shop:number;total:number};

// Two scopes, named so a call site says which one it means.
//   MONEY_SCOPE: demo is not money, an archived member's payment is - the club took that cash.
//   COUNT_SCOPE: the member list a club reads excludes demo and archived members, so the count does too.
// Passing the wrong one is how 200 of real cash disappeared from the branch summary while the count
// and the money disagreed about who exists.
export type CollectionsScope={branch?:string;demo?:'exclude'|'include';archived?:'exclude'|'include'};
export const MONEY_SCOPE:CollectionsScope={demo:'exclude',archived:'include'};
export const COUNT_SCOPE:CollectionsScope={demo:'exclude',archived:'exclude'};

export function collectionsIn(state:GymState,inside:(day:string)=>boolean,shopDay:(at:string)=>string,scope:CollectionsScope=MONEY_SCOPE):Collections{
  let membership=0,coaching=0,advance=0,shop=0;
  const inScope=(id:string)=>{
    const m=state.members.find(m=>m.id===id);
    if(!m)return false;
    if(scope.demo!=='include'&&m.demo)return false;
    if(scope.archived!=='include'&&m.archived)return false;
    return true;
  };
  for(const p of state.payments){if(p.voided||!inside(p.day))continue;if(scope.branch&&p.branch!==scope.branch)continue;if(!inScope(p.member))continue;const split=paymentBreakdown(state,p);membership+=split.membership;coaching+=split.coaching;advance+=split.credit;}
  for(const sale of state.shopSales??[]){
    // A seeded demo sale is not money: the four sample rows carried 31,600 EGP into every
    // collection figure while the shop had no product behind them.
    if(sale.voided||sale.demo===true)continue;if(scope.branch&&sale.branch!==scope.branch)continue;
    if(inside(shopDay(sale.at)))shop+=sale.total;
    for(const r of sale.returns??[])if(inside(shopDay(r.at)))shop-=r.quantity*sale.lines[r.line].price;
  }
  return {membership,coaching,advance,shop,total:membership+coaching+advance+shop};
}
