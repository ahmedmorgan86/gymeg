// What a club owes for its plan, including any branch past the number the plan
// includes. One pure rule, so the pricing page, the club's order form and the tests
// cannot drift apart: an extra branch costs `extraBranchMinor` a month, and a year
// costs as many months as the plan's own yearly price already uses (ten today).
export type PlanPrice = {
  monthlyMinor: number;
  annualMinor: number;
  extraBranchMinor: number;
  includedBranches: number;
};

export type SubscriptionQuote = {
  extraBranches: number;
  baseMinor: number;
  extrasMinor: number;
  totalMinor: number;
};

const whole = (value: number) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

// The plan's yearly price is written as N months of the monthly price. Read N from the
// plan instead of hardcoding ten, so a plan priced differently still bills its extras
// on the same footing as its base.
export function annualMonths(price: Pick<PlanPrice, 'monthlyMinor' | 'annualMinor'>): number {
  const monthly = whole(price.monthlyMinor);
  const annual = whole(price.annualMinor);
  if (!monthly || !annual) return 10;
  const months = Math.round(annual / monthly);
  return months >= 1 && months <= 12 ? months : 10;
}

export function extraBranchesFor(includedBranches: number, branchCount: number): number {
  const included = whole(includedBranches);
  const branches = whole(branchCount);
  return Math.max(0, branches - included);
}

export function quoteSubscription(
  price: PlanPrice,
  mode: 'monthly' | 'annual',
  branchCount: number,
): SubscriptionQuote {
  const extraBranches = extraBranchesFor(price.includedBranches, branchCount);
  const perMonth = extraBranches * whole(price.extraBranchMinor);
  const baseMinor = mode === 'annual' ? whole(price.annualMinor) : whole(price.monthlyMinor);
  const extrasMinor = mode === 'annual' ? perMonth * annualMonths(price) : perMonth;
  return { extraBranches, baseMinor, extrasMinor, totalMinor: baseMinor + extrasMinor };
}
