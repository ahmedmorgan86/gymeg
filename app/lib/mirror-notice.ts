/**
 * What the club is told when the workspace it is looking at came from the backup copy.
 *
 * Two jobs, both pure so they can be tested without a database: turn the mirror's freshness
 * into a sentence a person reads, and turn a refused action into the exact words that say it
 * was not done. Nothing here decides anything: the copy is for looking, and every action that
 * would decide money or attendance is refused, never queued and never silently dropped.
 *
 * The wording rules from the design spec (/downloads/mirror-readonly-age-stamp-spec.md):
 * the staff sentence states the fact and the time; the member sentence is shorter and calmer;
 * a refusal says what was not done, and why, and never says "error".
 */
export type MirrorNotice={asOf:string|null;boundMinutes:number};

/** Age of the copy in whole minutes, or null when the copy's own timestamp is unknown. */
export function ageMinutes(notice:MirrorNotice,now:number=Date.now()):number|null{
  if(!notice.asOf)return null;
  const at=Date.parse(notice.asOf);
  if(!Number.isFinite(at))return null;
  return Math.max(0,Math.floor((now-at)/60000));
}

const arHours=(h:number)=>h===1?'ساعة':h===2?'ساعتين':h<=10?`${h} ساعات`:`${h} ساعة`;
const arMinutes=(m:number)=>m===1?'دقيقة':m===2?'دقيقتين':m<=10?`${m} دقائق`:`${m} دقيقة`;

function arSpan(minutes:number){
  if(minutes<1)return 'أقل من دقيقة';
  if(minutes<60)return arMinutes(minutes);
  const h=Math.floor(minutes/60),m=minutes%60;
  return m===0?arHours(h):`${arHours(h)} و${arMinutes(m)}`;
}
function enSpan(minutes:number){
  if(minutes<1)return 'less than a minute';
  if(minutes<60)return minutes===1?'1 minute':`${minutes} minutes`;
  const h=Math.floor(minutes/60),m=minutes%60;
  const hours=h===1?'1 hour':`${h} hours`;
  return m===0?hours:`${hours} ${m===1?'1 minute':`${m} minutes`}`;
}

/**
 * The stamp. `asOf` is the mirror's last successful pull; when it is unknown the sentence
 * admits a bound instead of inventing a time, because a stamp with a wrong time in it is worse
 * than no stamp at all.
 */
export function stampText(notice:MirrorNotice,ar:boolean,now:number=Date.now()){
  const age=ageMinutes(notice,now);
  if(age===null){
    return ar
      ? `دي نسخة احتياطية · آخر تحديث مش معروف بالظبط، ممكن يكون أقدم من ${arSpan(notice.boundMinutes)}`
      : `This is a backup copy · the last refresh is not confirmed, it may be older than ${enSpan(notice.boundMinutes)}`;
  }
  return ar
    ? `دي نسخة احتياطية · آخر تحديث قبل ${arSpan(age)}`
    : `This is a backup copy · last updated ${enSpan(age)} ago`;
}

/** The same fact for a member: shorter, no technical words. */
export function memberStampText(notice:MirrorNotice,ar:boolean,now:number=Date.now()){
  const age=ageMinutes(notice,now);
  if(age===null){
    return ar
      ? `البيانات دي ممكن تكون قديمة شوية (أقدم من ${arSpan(notice.boundMinutes)})`
      : `This information may be a little out of date (older than ${enSpan(notice.boundMinutes)})`;
  }
  return ar
    ? `البيانات دي من آخر تحديث قبل ${arSpan(age)}`
    : `This information is from ${enSpan(age)} ago`;
}

export type RefusedAction='attendance'|'money'|'memberCheckin';

/**
 * The words for a refused action.
 *
 * `deviceKept` is true when offline storage is on and the desk device has already stored the
 * visit: then the sentence must say it is safe on this device and will send itself, because
 * that is the truth and "not recorded" would be a lie in the other direction.
 */
export function refusalText(action:RefusedAction,ar:boolean,deviceKept=false){
  if(action==='memberCheckin'){
    return ar
      ? 'الحضور مش متاح دلوقتي، والمحاولة دي ما اتسجلتش'
      : 'Check-in is not available right now, and this attempt was not recorded';
  }
  if(action==='money'){
    return ar
      ? 'الدفع والفواتير مش متاحين على النسخة الاحتياطية، والعملية دي ما اتنفذتش'
      : 'Payments and invoices are not available on the backup copy, and nothing was charged';
  }
  return deviceKept
    ? (ar
      ? 'الزيارة اتحفظت على الجهاز ده وهتتبعت لوحدها أول ما الاتصال يرجع'
      : 'The visit is saved on this device and will send itself when the connection returns')
    : (ar
      ? 'الزيارة ما اتسجلتش · الحضور مش متاح على النسخة الاحتياطية'
      : 'The visit was not recorded · check-in is not available on the backup copy');
}

/** Which refusal a rejected operation maps to, or null when the operation is not one of them. */
export function refusedActionFor(operationType:string):RefusedAction|null{
  if(operationType==='member.checkin'||operationType==='member.self.checkin')return 'memberCheckin';
  if(/^(visit\.|device\.)/.test(operationType))return 'attendance';
  if(/^(payment\.|invoice\.|member\.renew)/.test(operationType))return 'money';
  return null;
}

/**
 * What to show when the server refused a write because it reached the mirror.
 *
 * The server answers 503 `readOnlyFailover` for that case. Anything else (a 409, a validation
 * error) is not this: it keeps its own message. Returning null means "not a mirror refusal",
 * so a caller can fall back to the existing error handling without inventing a reason.
 */
export function mirrorRefusalMessage(status:number,errorCode:string|undefined,operationType:string,ar:boolean,deviceKept=false):string|null{
  if(status!==503||errorCode!=='readOnlyFailover')return null;
  const action=refusedActionFor(operationType)??'attendance';
  return refusalText(action,ar,deviceKept);
}
