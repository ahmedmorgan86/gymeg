/** Arabic counts need the noun to agree with the number, and the app used to paste the
 *  number in front of a fixed singular ("2 زيارة", "من 2 عضو"). This picks the form:
 *  one and two use their own word, 3-10 take the plural, 11 and above the singular again. */
export type ArabicCountForms={one:string;two:string;few:string;many:string};

export function arabicCount(value:number,forms:ArabicCountForms):string{
  const n=Math.abs(Math.trunc(Number.isFinite(value)?value:0));
  if(n===1) return forms.one;
  if(n===2) return forms.two;
  if(n>=3&&n<=10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}
