export function latinDigits(value:string){return value.replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));}

/** What a person types between the digits: spaces (including the non-breaking one a phone
 *  keyboard inserts), dots, brackets, slashes, underscores and dashes of every width. */
const PHONE_SEPARATORS=/[\s().\-‐-―_/\\]/g;

/**
 * One number, one stored shape: E.164 (+201012345678).
 *
 * Every entry point takes the number the way a person actually writes it and this returns
 * the same string for all of them: 01012345678, 0101 234 5678, 0101-234-5678,
 * +20 101 234 5678, 00201012345678, 201012345678, 1012345678 (no leading zero), and the
 * same digits in Arabic-Indic or Persian numerals. A number that is already E.164 comes
 * back unchanged.
 *
 * Null means the text is not a number at all - a landline, a word, an empty field. The
 * caller decides whether to refuse it or to keep it exactly as it was typed; this function
 * never guesses a number and never mangles one it cannot read.
 *
 * A landline written with its country code (+2034567890) is a valid E.164 number and is
 * treated as one: nothing here can tell it from a mobile without a carrier lookup, so it is
 * not listed as unreachable. The provider's rejection is the only signal for it, and that is
 * the accepted cost of never refusing a real number.
 */
export function normalizeMemberPhone(value:unknown){
 if(typeof value!=='string'||value.length>50)return null;
 let phone=latinDigits(value).replace(PHONE_SEPARATORS,'');
 if(!phone)return null;
 if(phone.startsWith('00'))phone='+'+phone.slice(2);
 if(phone.startsWith('+'))return /^\+[1-9][0-9]{7,14}$/.test(phone)?phone:null;
 // Egypt first: the clubs are there, and a number typed without a country code is theirs.
 if(/^01[0125][0-9]{8}$/.test(phone))return '+20'+phone.slice(1);
 if(/^1[0125][0-9]{8}$/.test(phone))return '+20'+phone;
 if(/^201[0125][0-9]{8}$/.test(phone))return '+'+phone;
 // Anything else has to carry its country code: a bare run of digits is not guessed into a
 // country, because a guess that is wrong sends a message to a stranger and a guess that is
 // right was never needed. 2012345678 is an Egyptian landline, not +20 12345678.
 return null;
}

/**
 * A number the club may keep even though it cannot be dialled: a landline, a foreign number
 * written without its country code, a number with a note next to it. It is stored as typed and
 * listed as unreachable for WhatsApp, which is better than refusing to save the member.
 *
 * A mistyped Egyptian mobile is not one of these. 01 followed by anything other than nine
 * digits is a typo, and keeping it would quietly park the member on a number that reaches
 * nobody; the club is asked to correct it instead.
 */
export function keepsTypedPhone(value:unknown){
 if(typeof value!=='string')return false;
 const raw=value.trim();
 if(!raw||raw.length>40)return false;
 const digits=latinDigits(raw).replace(/\D/g,'');
 if(digits.length<6)return false;
 if(digits.startsWith('01')&&digits.length!==11)return false;
 if(digits.startsWith('1')&&digits.length!==10)return false;
 return true;
}

/**
 * The form the club reads out loud: an Egyptian number shows as 0XXXXXXXXXX whatever shape
 * is stored, so a club that types 01012345678 keeps reading 01012345678 after E.164 storage.
 * Anything that is not a parseable number is shown exactly as it was kept.
 */
export function displayMemberPhone(value:unknown){
 const e164=normalizeMemberPhone(value);
 if(e164&&e164.startsWith('+20')&&e164.length===13)return '0'+e164.slice(3);
 return typeof value==='string'?value:'';
}

/** The digits a wa.me link needs: no plus, no separators. Empty when the number is unusable. */
export function memberPhoneDigits(value:unknown){const e164=normalizeMemberPhone(value);return e164?e164.slice(1):'';}

export function normalizeMemberPin(value:unknown){if(typeof value!=='string'||value.length>20)return null;const pin=latinDigits(value.trim());return /^[0-9]{6}$/.test(pin)?pin:null;}
