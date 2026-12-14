/** Prices shared by the server (authoritative) and the pricing page (display). */

export const CUSTOM_CREDITS = { min: 50, max: 10_000, step: 50 } as const;

const TIERS = [
  { upTo: 500, rate: 0.6 },
  { upTo: 1500, rate: 0.5 },
  { upTo: Infinity, rate: 0.45 },
] as const;

export function isValidCreditAmount(credits: number) {
  return Number.isInteger(credits) && credits >= CUSTOM_CREDITS.min && credits <= CUSTOM_CREDITS.max && credits % CUSTOM_CREDITS.step === 0;
}

/** Graduated price in whole taka, so buying more never costs less in total. */
export function customCreditPrice(credits: number) {
  let paisa = 0;
  let from = 0;
  for (const tier of TIERS) {
    const units = Math.max(0, Math.min(credits, tier.upTo) - from);
    paisa += units * Math.round(tier.rate * 100);
    from = tier.upTo;
  }
  return Math.ceil(paisa / 100);
}

export type BillingInterval = 'month' | 'half_year' | 'year';

export const INTERVALS: Record<BillingInterval, { months: number; days: number; label: string }> = {
  month: { months: 1, days: 30, label: '1 month' },
  half_year: { months: 6, days: 182, label: '6 months' },
  year: { months: 12, days: 365, label: '12 months' },
};

export function parseInterval(value: unknown): BillingInterval {
  return value === 'year' || value === 'half_year' ? value : 'month';
}

export function planPrice(
  plan: { monthlyPrice?: number; halfYearlyPrice?: number; yearlyPrice?: number },
  interval: BillingInterval,
) {
  const monthly = Number(plan.monthlyPrice ?? 0);
  if (interval === 'year') return Number(plan.yearlyPrice || monthly * 10);
  if (interval === 'half_year') return Number(plan.halfYearlyPrice || Math.round(monthly * 6 * 0.9));
  return monthly;
}

/** The plan numbers this credit system was designed around. */
export const PLAN_DEFAULTS: Record<string, { monthlyCredits: number; maxRolloverCredits: number; metadataLimit: number; halfYearlyPrice: number }> = {
  free: { monthlyCredits: 20, maxRolloverCredits: 0, metadataLimit: 500, halfYearlyPrice: 0 },
  creator: { monthlyCredits: 500, maxRolloverCredits: 500, metadataLimit: 0, halfYearlyPrice: 1079 },
  pro: { monthlyCredits: 2000, maxRolloverCredits: 2000, metadataLimit: 0, halfYearlyPrice: 2699 },
  studio: { monthlyCredits: 6000, maxRolloverCredits: 6000, metadataLimit: 0, halfYearlyPrice: 5399 },
};
