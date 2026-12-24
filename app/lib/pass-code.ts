/** Single source for the code on a membership pass: QR, barcode and the printed serial all use this exact string.
 *
 * The card serial used to be the only source, so a member with no active card got an empty string and the
 * pass rendered a QR with no identity on it - a member standing at the door with nothing to scan. The
 * membership number is the fallback: the reception scan (app/lib/domain.ts, visit.scan) matches a member by
 * card OR membership number, so a QR carrying the number scans and checks in exactly like the card.
 * The member id is deliberately NOT used: no scanner path matches it, so it would look scannable and fail. */
export function passCode(member:{card?:string|null;membershipNumber?:string|null}):string{
 const card=(member.card??'').trim().toUpperCase();
 if(card)return card;
 return (member.membershipNumber??'').trim().toUpperCase();
}
