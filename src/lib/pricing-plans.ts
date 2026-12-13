import { OFFICIAL_PLANS_SEED } from '@/server/credits/plan-seed';
import type { BillingInterval } from '@/server/credits/pricing';

export interface IPlanData {
  _id?: string;
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  halfYearlyPrice?: number;
  yearlyPrice: number;
  price?: number;
  currency?: string;
  monthlyCredits: number;
  metadataLimit?: number;
  batchLimit?: number;
  creditRolloverEnabled?: boolean;
  maxRolloverCredits?: number;
  activeDeviceLimit?: number;
  badgeText?: string;
  isPopular?: boolean;
  ctaText?: string;
  features: string[];
  sortOrder?: number;
}

export const FALLBACK_PLANS: IPlanData[] = OFFICIAL_PLANS_SEED;

export const BILLING_OPTIONS: { id: BillingInterval; label: string }[] = [
  { id: 'month', label: '1 month' },
  { id: 'half_year', label: '6 months' },
  { id: 'year', label: '12 months' },
];

export const BILLING_SUFFIX: Record<BillingInterval, string> = { month: '/ month', half_year: '/ 6 months', year: '/ year' };

export const COMPARISON_CATEGORIES = [
  {
    category: 'Credits & limits',
    items: [
      { name: 'AI metadata', free: '500 files / month', creator: 'Unlimited*', pro: 'Unlimited*', studio: 'Unlimited*' },
      { name: 'Download credits', free: '20 / month', creator: '500 / month', pro: '2,000 / month', studio: '6,000 / month' },
      { name: 'Price of one download', free: '1 credit', creator: '1 credit', pro: '1 credit', studio: '1 credit' },
      { name: 'Unused credits roll over', free: '—', creator: 'One month', pro: 'One month', studio: 'One month' },
      { name: 'Buy extra credits', free: '✓', creator: '✓', pro: '✓', studio: '✓' },
      { name: 'Batch limit', free: '5 files', creator: '25 files', pro: '100 files', studio: '250 files' },
      { name: 'Active devices', free: '1', creator: '2', pro: '3', studio: '5' },
    ],
  },
  {
    category: 'Tools',
    items: [
      { name: 'All creative studios', free: '✓', creator: '✓', pro: '✓', studio: '✓' },
      { name: 'Offline background remover', free: '✓', creator: '✓', pro: '✓', studio: '✓' },
      { name: 'Your own AI API keys', free: '✓', creator: '✓', pro: '✓', studio: '✓' },
    ],
  },
];
