// The words a club reads when its subscription is closed, kept out of the component so the
// three states can be checked without rendering anything. One message for all three would
// tell a suspended club something untrue, so each state names itself.
import type {ClosedCode} from './licensing';

export const LOCK_CODES:ClosedCode[]=['trialExpired','subscriptionEnded','subscriptionSuspended'];
export function isLockCode(value:unknown):value is ClosedCode{return typeof value==='string'&&(LOCK_CODES as string[]).includes(value);}

export type LockCopy={title:string;body:string;cta:string};

export function subscriptionLockCopy(code:ClosedCode,ar:boolean,date:string):LockCopy{
 if(code==='trialExpired')return{
  title:ar?'انتهت التجربة المجانية':'Free trial ended',
  body:ar
   ?`انتهت تجربة ناديك${date?' في '+date:''}. الحساب مقفول لحد ما يبدأ الاشتراك. البيانات كلها محفوظة زي ما هي.`
   :`Your club's free trial ended${date?' on '+date:''}. The account stays closed until a subscription starts. All club data is retained exactly as it was.`,
  cta:ar?'ادفع وفعّل الاشتراك':'Pay and activate the subscription',
 };
 if(code==='subscriptionSuspended')return{
  title:ar?'الاشتراك موقوف':'Subscription suspended',
  body:ar
   ?'أوقف مسؤول المنصة تشغيل ناديك. البيانات كلها محفوظة، والرجوع بكلمة منه.'
   :'The platform owner has suspended this club. All data is retained, and it comes back as soon as they resume it.',
  cta:ar?'الاشتراك والتواصل':'Subscription & contact',
 };
 return{
  title:ar?'انتهى اشتراك النادي':'Club subscription ended',
  body:ar
   ?`انتهى اشتراك ناديك${date?' في '+date:''}. الحساب مقفول لحد التجديد، والبيانات كلها محفوظة. حوّل قيمة الاشتراك وسجّل رقم التحويل في صفحة الاشتراك، أو كلّم مسؤول المنصة.`
   :`Your club's subscription ended${date?' on '+date:''}. The account is closed until it is renewed, and every record is retained. Transfer the subscription amount and enter the transfer reference on the subscription page, or contact the platform owner.`,
  cta:ar?'التجديد والتفعيل':'Renew & activate',
 };
}

/** Shown only when the lock arrived while the person was working: their edit is gone. */
export function unsavedWorkNote(ar:boolean){
 return ar
  ? 'أي تعديل كنت بتكتبه وقت القفل لم يُحفظ. ارجع بعد التفعيل وأدخله تاني.'
  : 'Any edit you were making when the lock arrived was not saved. Enter it again after activation.';
}
