import type {GymState,Member} from './domain.ts';

/**
 * Membership number: the registration date (YYYYMMDD), a dash, then the next sequence for that date.
 * The card number stays the barcode/QR value the member scans; the two are separate fields.
 */
export function membershipPrefix(joined:string){return `${joined.replaceAll('-','')}-`;}

/** Four digits so numbers keep their width and sort correctly next to older date-based ones. */
const serial=(n:number)=>String(n).padStart(4,'0');

export function nextMembershipNumber(state:GymState,joined:string){
  const prefix=membershipPrefix(joined);
  let max=0;
  for(const member of state.members){
    const value=member.membershipNumber;
    if(typeof value!=='string'||!value.startsWith(prefix))continue;
    const sequence=Number(value.slice(prefix.length));
    if(Number.isSafeInteger(sequence)&&sequence>max)max=sequence;
  }
  return `${prefix}${serial(max+1)}`;
}

/** A membership number that was never chosen by the club is the card code echoed back (or empty). */
export function isCardEcho(member:Member){
  const value=member.membershipNumber;
  if(!value)return true;
  if(value===member.card)return true;
  return Boolean(member.cards?.some(card=>card.code===value));
}

/**
 * Renumber only the members whose membership number is the card code or empty, oldest registration first,
 * one sequence per registration date. Card numbers, cards and barcodes are never touched.
 */
export function renumberMemberships(state:GymState){
  const kept=new Set<string>(),pending:Member[]=[];
  for(const member of state.members){
    if(isCardEcho(member))pending.push(member);
    else kept.add(String(member.membershipNumber));
  }
  pending.sort((a,b)=>a.joined.localeCompare(b.joined)||a.id.localeCompare(b.id));
  const counters=new Map<string,number>();
  let changed=0;
  for(const member of pending){
    const prefix=membershipPrefix(member.joined);
    let sequence=counters.get(prefix)??0,candidate='';
    do{sequence+=1;candidate=prefix+serial(sequence);}while(kept.has(candidate));
    counters.set(prefix,sequence);
    member.membershipNumber=candidate;
    kept.add(candidate);
    changed+=1;
  }
  return changed;
}
