// Subscription lifecycle events: one append-only record per state transition, so
// trial-to-paid conversion, review time and rejection reasons can be reported
// without mining the free-form audit log. Pure helpers here; the commercial
// actions write the row inside the same transaction as the transition itself.
export const SUBSCRIPTION_EVENT_KINDS = [
  'trial_started', 'activated', 'renewed', 'grace_started', 'locked',
  'cancelled', 'suspended', 'resumed', 'payment_submitted',
  'payment_approved', 'payment_rejected', 'refunded',
] as const;
export type SubscriptionEventKind = typeof SUBSCRIPTION_EVENT_KINDS[number];

export type SubscriptionEvent = {
  tenantId: string;
  kind: SubscriptionEventKind;
  planId?: string | null;
  mode?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
  endsAt?: string | null;
  actor?: string | null;
  note?: string | null;
};

// The published catalogue. An order for one of these at a published term is
// priced by the catalogue itself, so it starts awaiting_payment with the exact
// amount instead of waiting for a hand-typed quotation. Custom agreements,
// maintenance and perpetual terms keep the quote step.
export const LISTED_PLAN_IDS = ['basic', 'standard', 'pro'] as const;

export function listedOrderAmount(
  planId: string,
  mode: string,
  quoteTotalMinor: number,
): number | null {
  if (!(LISTED_PLAN_IDS as readonly string[]).includes(planId)) return null;
  if (mode !== 'monthly' && mode !== 'annual') return null;
  return Number.isSafeInteger(quoteTotalMinor) && quoteTotalMinor > 0 ? quoteTotalMinor : null;
}

// First paid activation versus a renewal of a paid term: the distinction the
// conversion report is built on. Trial and pending licences activate; a paid
// mode renews even if it had already locked.
export function activationKind(previousMode: string | null | undefined): 'activated' | 'renewed' {
  return previousMode === 'monthly' || previousMode === 'annual' || previousMode === 'perpetual'
    ? 'renewed'
    : 'activated';
}

const clean = (value: unknown, max = 80) =>
  String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

// The platform owner's phone alert when a transfer lands for review: club, plan,
// amount and order, so the review can start from the notification alone.
export function reviewAlertText(detail: {
  club?: string | null;
  plan?: string | null;
  mode?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
  orderId?: string | null;
}): string {
  const lines = ['GymEG — تحويل جديد بانتظار المراجعة'];
  if (clean(detail.club)) lines.push(`النادي: ${clean(detail.club)}`);
  const plan = [clean(detail.plan, 40), clean(detail.mode, 20)].filter(Boolean).join(' · ');
  if (plan) lines.push(`الباقة: ${plan}`);
  if (typeof detail.amountMinor === 'number' && Number.isFinite(detail.amountMinor)) {
    lines.push(`المبلغ: ${(detail.amountMinor / 100).toFixed(2)} ${clean(detail.currency, 8) || 'EGP'}`);
  }
  if (clean(detail.orderId, 40)) lines.push(`رقم الطلب: ${clean(detail.orderId, 40).slice(0, 8).toUpperCase()}`);
  lines.push('راجع من لوحة المنصة ← طلبات التفعيل.');
  return lines.join('\n');
}
