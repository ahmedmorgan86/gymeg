import type {GymState,Payment} from './domain.ts';
import type {Invoice} from './extensions.ts';
export function invoiceOutstanding(state:GymState,invoice:Invoice){return invoice.voided?0:invoice.total-invoice.allocations.filter(a=>state.payments.some(p=>p.id===a.payment&&!p.voided&&p.member===invoice.member&&p.branch===invoice.branch)).reduce((sum,a)=>sum+a.minor,0);}
export function paymentAvailable(state:GymState,payment:Payment){if(payment.voided)return 0;return Math.max(0,payment.minor-(state.invoices??[]).filter(i=>!i.voided).reduce((sum,i)=>sum+i.allocations.filter(a=>a.payment===payment.id).reduce((n,a)=>n+a.minor,0),0));}
export function memberCredit(state:GymState,member:string,branch:string){return state.payments.filter(p=>p.member===member&&p.branch===branch&&p.creditable).reduce((sum,p)=>sum+paymentAvailable(state,p),0);}
export function allocatePayment(state:GymState,payment:Payment,invoice:Invoice,minor:number){if(payment.voided||invoice.voided||payment.member!==invoice.member||payment.branch!==invoice.branch||!Number.isSafeInteger(minor)||minor<=0||minor>paymentAvailable(state,payment)||minor>invoiceOutstanding(state,invoice))throw Error('allocation');const existing=invoice.allocations.find(a=>a.payment===payment.id);if(existing)existing.minor+=minor;else invoice.allocations.push({payment:payment.id,minor});}
// One allocator, one order: open invoices by due date, then by the date they were created, so a
// member's money always settles the oldest debt first. Cash used to be oldest-first and credit
// newest-first, which is two rules in one ledger: a member with 200 of credit who bought a 100
// add-on ended up owing 100 on the older invoice with 200 still sitting there, and the club chased
// money it already had.
export function openInvoicesFor(state:GymState,member:string,branch:string){
 return (state.invoices??[]).filter(i=>i.member===member&&i.branch===branch&&!i.voided&&invoiceOutstanding(state,i)>0)
  .sort((a,b)=>a.due.localeCompare(b.due)||(a.at??'').localeCompare(b.at??''));
}
/** Spread an amount of this payment's available money across the member's open invoices, oldest first. */
export function allocateAcrossInvoices(state:GymState,payment:Payment,amount:number){
 const available=paymentAvailable(state,payment);
 let left=Math.max(0,Math.min(amount,available));
 const planned=left;
 for(const invoice of openInvoicesFor(state,payment.member,payment.branch)){
  if(left<=0)break;
  const minor=Math.min(left,paymentAvailable(state,payment),invoiceOutstanding(state,invoice));
  if(minor>0){allocatePayment(state,payment,invoice,minor);left-=minor;}
 }
 return planned-left;
}
export function settlePayment(state:GymState,payment:Payment){allocateAcrossInvoices(state,payment,paymentAvailable(state,payment));stampSplit(state,payment);}
// Credit is allocated the same way cash is: across every open invoice of that member, oldest due
// first, not only onto the invoice that happened to be created last.
/** Void an invoice and give its money back to the member as advance credit.
 *
 * A receipt that paid an invoice has no other home once the invoice is voided: `paymentAvailable`
 * ignores voided invoices, so the amount becomes unallocated - but only a creditable receipt counts
 * as credit, and a receipt created by a sale is not creditable. Leaving that alone is how 150 EGP
 * of cash stayed collected with nothing to show for it when a paid booking was cancelled
 * (measured 22 December 2026). One rule for every caller: the receipt becomes creditable, so the
 * released money is the member's credit and can settle their next invoice.
 */
export function voidInvoiceWithRelease(state:GymState,invoice:Invoice){
  if(invoice.voided)return invoice;
  invoice.voided=true;
  for(const allocation of invoice.allocations){
    const payment=state.payments.find(p=>p.id===allocation.payment&&!p.voided);
    if(!payment)continue;
    payment.creditable=true;
    // A receipt's split is stamped when the money is taken, and a report reads that stamp. Leaving it
    // alone would keep the released amount filed as membership revenue for an invoice that no longer
    // exists, while the same money also shows as available credit - the same money counted twice in
    // two lines of the same report (accounting review, 23 December 2026). The released part moves to
    // advance; the total does not change, so a closed month is not rewritten.
    if(payment.split){
      let left=allocation.minor;
      const fromMembership=Math.min(left,payment.split.membership);
      payment.split.membership-=fromMembership;left-=fromMembership;
      const fromCoaching=Math.min(left,payment.split.coaching);
      payment.split.coaching-=fromCoaching;left-=fromCoaching;
      // Only what actually came out of the other two buckets moves: a receipt already stamped as
      // advance keeps its split, and adding the allocation again would invent money.
      payment.split.advance+=fromMembership+fromCoaching;
    }
  }
  // The allocations move off the invoice: a voided invoice carrying a live payment is the shape the
  // backup validator refuses ("voided invoice payment"), and it is the shape that used to make the
  // void impossible in the first place. The receipt keeps its amount, day and stamped split, so the
  // cash history is unchanged; only the link to a charge that no longer exists is dropped.
  invoice.allocations=[];
  return invoice;
}
export function applyMemberCredit(state:GymState,invoice:Invoice){
 for(const payment of state.payments.filter(p=>p.member===invoice.member&&p.branch===invoice.branch&&p.creditable&&!p.voided).sort((a,b)=>a.day.localeCompare(b.day)))
  allocateAcrossInvoices(state,payment,paymentAvailable(state,payment));
}
function computeSplit(state:GymState,payment:Payment){let coaching=0,allocated=0;for(const invoice of state.invoices??[]){if(invoice.voided)continue;for(const allocation of invoice.allocations.filter(a=>a.payment===payment.id)){allocated+=allocation.minor;if(invoice.category==='coaching')coaching+=allocation.minor;}}if(payment.category==='coaching'&&!allocated&&!payment.creditable)coaching=payment.minor;const credit=payment.creditable?Math.max(0,payment.minor-allocated):0;return{membership:payment.minor-coaching-credit,coaching,credit};}

// A receipt's classification is fixed when the money is taken. Deriving it from today's allocations
// meant a November payment recorded as advance read as membership revenue in November the moment it
// was spent in December, so two exports of a closed month disagreed in a column that goes to an
// accountant. A later allocation is a new movement, not a rewrite of the past.
export function paymentBreakdown(state:GymState,payment:Payment){
 if(payment.split)return{membership:payment.split.membership,coaching:payment.split.coaching,credit:payment.split.advance};
 return computeSplit(state,payment);
}
/** Freeze the split on the row, once, right after the money is first settled. */
export function stampSplit(state:GymState,payment:Payment){
 if(!payment.split){const live=computeSplit(state,payment);payment.split={membership:live.membership,coaching:live.coaching,advance:live.credit};}
}
