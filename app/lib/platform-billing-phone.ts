import {normalizeMemberPhone} from './member-phone-format.ts';

export function normalizePlatformBillingPhone(value: unknown): string | null {
  const phone = normalizeMemberPhone(value);
  return phone && /^\+201[0125][0-9]{8}$/.test(phone) ? phone : null;
}
