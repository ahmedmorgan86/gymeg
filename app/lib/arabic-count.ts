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

/** Shared nouns so call sites stay short and the forms stay in one place. */
export const arabicForms={
  member:{one:'عضو واحد',two:'عضوين',few:'أعضاء',many:'عضو'},
  visit:{one:'زيارة واحدة',two:'زيارتين',few:'زيارات',many:'زيارة'},
  proposal:{one:'مقترح واحد',two:'مقترحين',few:'مقترحات',many:'مقترح'},
  day:{one:'يوم واحد',two:'يومين',few:'أيام',many:'يومًا'},
  minute:{one:'دقيقة واحدة',two:'دقيقتان',few:'دقائق',many:'دقيقة'},
  second:{one:'ثانية واحدة',two:'ثانيتان',few:'ثوانٍ',many:'ثانية'},
  template:{one:'قالب واحد',two:'قالبين',few:'قوالب',many:'قالب'},
  reminder:{one:'تذكير واحد',two:'تذكيرين',few:'تذكيرات',many:'تذكير'},
  number:{one:'رقم واحد',two:'رقمين',few:'أرقام',many:'رقم'},
  message:{one:'رسالة واحدة',two:'رسالتين',few:'رسائل',many:'رسالة'},
  item:{one:'بند واحد',two:'بندان',few:'بنود',many:'بند'},
} as const;
