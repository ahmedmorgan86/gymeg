import {normalizeMemberPhone} from './member-phone-format.ts';

export function normalizePlatformBillingPhone(value: unknown): string | null {
  const phone = normalizeMemberPhone(value);
  // A subscriber part of eight zeros is not a number anyone owns; +201000000000 is the
  // placeholder this project used in seeds and docs, and it used to pass this check and reach
  // a checkout. It is refused exactly like a landline, so the caller shows its normal
  // "check your number" message instead of sending a payment to nobody.
  if (!phone || !/^\+201[0125][0-9]{8}$/.test(phone) || /^\+201[0125]0{8}$/.test(phone)) return null;
  return phone;
}
