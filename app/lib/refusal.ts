import {licenseState} from './licensing.ts';
import type {License} from './licensing.ts';

/**
 * A licence or a support session refuses a write with one of these codes. They are not network
 * failures, and saying "check the connection" for one of them sends the owner to look at their
 * internet while the club simply is not active. Every screen that writes reads its refusal here,
 * so the words are the same ones the workspace uses.
 */
export type RefusalCode = 'licenseReadOnly' | 'supportReadOnly';

export function refusalCode(value: unknown): RefusalCode | null {
  return value === 'licenseReadOnly' || value === 'supportReadOnly' ? value : null;
}

/**
 * `state` names the licence state exactly when the screen already holds the licence. Without it
 * the sentence names both possibilities instead of guessing, and still points at the way forward.
 */
export function refusalText(code: RefusalCode, ar: boolean, state?: string): string {
  if (code === 'supportReadOnly') {
    return ar
      ? 'جلسة دعم للقراءة فقط؛ لا يمكن تعديل بيانات النادي.'
      : 'Read-only support session; club records cannot be edited.';
  }
  if (state === 'pending' || state === 'suspended') {
    return ar
      ? 'ناديك لم يُفعّل بعد، فلم يُحفظ أي تعديل. افتح الأندية والتراخيص وابدأ التجربة المجانية أو أكمل التفعيل.'
      : 'Your club is not active yet, so nothing was saved. Open Clubs & licenses to start the free trial or finish activation.';
  }
  if (state) {
    return ar
      ? 'انتهى ترخيص النادي أو أُوقف، فلم يُحفظ أي تعديل. افتح الأندية والتراخيص للتجديد.'
      : "Your club's licence has ended or is suspended, so nothing was saved. Open Clubs & licenses to renew.";
  }
  return ar
    ? 'ناديك لم يُفعّل بعد أو انتهى ترخيصه، فلم يُحفظ أي تعديل. افتح الأندية والتراخيص لبدء التجربة أو التجديد.'
    : 'Your club is not active yet or its licence has ended, so nothing was saved. Open Clubs & licenses to start the free trial or renew.';
}

/** Read the refusal out of a failed response without assuming it has a JSON body. */
export async function refusalFrom(response: Response): Promise<RefusalCode | null> {
  try {
    const body = (await response.json()) as {error?: unknown};
    return refusalCode(body?.error);
  } catch {
    return null;
  }
}

/** The licence state when the screen already holds the licence; undefined otherwise. */
export function licenceStateOf(license: unknown): string | undefined {
  if (!license || typeof license !== 'object') return undefined;
  try {
    return licenseState(license as License).state;
  } catch {
    return undefined;
  }
}
