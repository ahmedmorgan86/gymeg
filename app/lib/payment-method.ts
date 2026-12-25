// The one place a payment method becomes words. Screens print this instead of the
// stored key, so a receipt never reads "cash" beside an Arabic amount.
const labels:Record<string,[string,string]>={cash:['نقدي','Cash'],card:['بطاقة','Card'],transfer:['تحويل','Transfer'],online:['دفع إلكتروني','Online'],app:['تطبيق','App'],instapay:['إنستاباي','InstaPay'],wallet:['محفظة إلكترونية','Mobile wallet']};
export function paymentMethodLabel(method:string|undefined|null,ar:boolean){
 const key=String(method??'').trim().toLowerCase();
 const hit=labels[key];
 return hit?(ar?hit[0]:hit[1]):String(method??'');
}
