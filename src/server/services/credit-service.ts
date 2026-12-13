import { connectToDatabase } from '@/server/db/mongodb';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { findDevUserById } from '@/server/auth/dev-auth';
import { inMemoryStore } from '@/server/db/in-memory-store';
import { CreditLedger } from '@/server/models/CreditLedger';
import { Payment } from '@/server/models/Payment';
import { Plan, OFFICIAL_PLANS_SEED } from '@/server/models/Plan';
import { Subscription } from '@/server/models/Subscription';
import { SystemSetting } from '@/server/models/SystemSetting';
import { User } from '@/server/models/User';
import * as logic from '@/server/credits/wallet-logic';
import type { CreditEvent, PlanSpec, Wallet } from '@/server/credits/wallet-logic';
import { MemoryWalletStore, updateWallet } from '@/server/credits/wallet-store';
import { mongoWalletStore } from '@/server/credits/wallet-mongo';
import { INTERVALS, PLAN_DEFAULTS, type BillingInterval } from '@/server/credits/pricing';
import { CREDIT_COSTS_SETTING, DEFAULT_CREDIT_COSTS, type CreditCostKey } from '@/server/services/credit-costs';

export { InsufficientCreditsError, MetadataQuotaError } from '@/server/credits/wallet-logic';

// Dev without a database: one store shared by every route bundle.
const shared = globalThis as typeof globalThis & { devWalletStore?: MemoryWalletStore };
const memoryStore = shared.devWalletStore ?? (shared.devWalletStore = new MemoryWalletStore());
const PRICING_MARKER = 'plan_pricing_v2';
let pricingReady = false;

/**
 * Moves the four official plans to the new credit numbers, once per database.
 * Later edits made in the admin panel are never overwritten.
 */
export async function ensurePlanPricing() {
  if (pricingReady || !hasMongoDbConfig()) return;
  await connectToDatabase();
  if (!(await SystemSetting.exists({ key: PRICING_MARKER }))) {
    for (const seed of OFFICIAL_PLANS_SEED) {
      const next = PLAN_DEFAULTS[seed.slug];
      if (!next) continue;
      // Missing plans are inserted whole; existing ones only get the new numbers and feature list.
      const { monthlyCredits, maxRolloverCredits, metadataLimit, halfYearlyPrice, features, ...rest } = seed;
      await Plan.updateOne(
        { slug: seed.slug },
        { $set: { monthlyCredits, maxRolloverCredits, metadataLimit, halfYearlyPrice, features }, $setOnInsert: rest },
        { upsert: true },
      );
    }
    await SystemSetting.updateOne({ key: PRICING_MARKER }, { $setOnInsert: { key: PRICING_MARKER, value: true } }, { upsert: true });
  }
  pricingReady = true;
}

type PlanDoc = {
  _id?: unknown;
  slug?: string;
  monthlyCredits?: number;
  creditRolloverEnabled?: boolean;
  maxRolloverCredits?: number;
  metadataLimit?: number;
};

export function planSpec(plan: PlanDoc | null | undefined, monthlyCredits?: number): PlanSpec {
  const slug = plan?.slug || 'free';
  const fallback = PLAN_DEFAULTS[slug] ?? PLAN_DEFAULTS.free;
  const credits = Number(monthlyCredits || plan?.monthlyCredits || fallback.monthlyCredits);
  // A custom paid plan with no limit set is unlimited, not held to the free plan's limit.
  const limit = Number(plan?.metadataLimit ?? PLAN_DEFAULTS[slug]?.metadataLimit ?? 0);
  return {
    slug,
    planId: plan?._id ? String(plan._id) : null,
    monthlyCredits: credits,
    rolloverCap: plan?.creditRolloverEnabled ? Number(plan.maxRolloverCredits || credits) : 0,
    metadataLimit: limit > 0 ? limit : null,
  };
}

function seedPlan(slug: string) {
  return OFFICIAL_PLANS_SEED.find((plan) => plan.slug === slug);
}

async function freeSpec(): Promise<PlanSpec> {
  if (!hasMongoDbConfig()) return planSpec(seedPlan('free'));
  const plan = await Plan.findOne({ slug: 'free' }).lean() as PlanDoc | null;
  return planSpec(plan ?? seedPlan('free'));
}

/** First access for a user: build the wallet from the old balance and subscription. */
async function walletFromLegacy(userId: string): Promise<Wallet> {
  const now = Date.now();
  if (!hasMongoDbConfig()) {
    const user = findDevUserById(userId);
    if (!user) throw new Error('USER_NOT_FOUND');
    return logic.createWallet({ userId, spec: await freeSpec(), paidUntil: null, legacy: user.credits }, now);
  }

  const user = await User.findById(userId).select('credits').lean() as { credits?: { monthly?: number; bonus?: number; used?: number } } | null;
  if (!user) throw new Error('USER_NOT_FOUND');
  const legacy = {
    monthly: Number(user.credits?.monthly ?? 0),
    bonus: Number(user.credits?.bonus ?? 0),
    used: Number(user.credits?.used ?? 0),
  };

  const sub = await Subscription.findOne({ userId, status: { $in: ['active', 'trial'] } }).sort({ createdAt: -1 }).lean() as {
    planId?: unknown; amount?: number; provider?: string; billingInterval?: string; monthlyCredits?: number;
    currentPeriodEnd?: Date | null; expiresAt?: Date | null;
  } | null;
  const plan = sub?.planId ? await Plan.findById(sub.planId).lean() as PlanDoc | null : null;
  const end = sub?.currentPeriodEnd ?? sub?.expiresAt;
  const paidUntil = end ? new Date(end).getTime() : null;

  if (!sub || !plan || plan.slug === 'free' || !paidUntil || paidUntil <= now) {
    return logic.createWallet({ userId, spec: await freeSpec(), paidUntil: null, legacy }, now);
  }

  // Current subscribers keep the monthly credits they paid for until their period ends.
  const bought = await Payment.findOne({ userId, status: 'approved', planId: sub.planId }).sort({ approvedAt: -1 }).lean() as { planSnapshot?: { credits?: number } } | null;
  const monthlyCredits = Number(sub.monthlyCredits || bought?.planSnapshot?.credits || Math.max(legacy.monthly, Number(plan.monthlyCredits ?? 0)));
  const cyclesLeft = sub.billingInterval === 'month' ? 0 : Math.max(0, Math.ceil((paidUntil - now) / logic.CYCLE_MS) - 1);
  return logic.createWallet({ userId, spec: planSpec(plan, monthlyCredits), paidUntil, cyclesLeft, legacy }, now);
}

/** Keeps the old User fields in step so existing screens keep showing correct numbers. */
async function mirrorUser(wallet: Wallet) {
  const { monthly, bonus, used } = logic.balanceOf(wallet, Date.now());
  if (!hasMongoDbConfig()) {
    const user = findDevUserById(wallet.userId);
    if (user) Object.assign(user, { credits: { monthly, bonus, used }, planId: wallet.plan.planId ?? wallet.plan.slug });
    return;
  }
  await User.updateOne(
    { _id: wallet.userId },
    {
      $set: {
        'credits.monthly': monthly,
        'credits.bonus': bonus,
        'credits.used': used,
        updatedAt: new Date(),
        ...(wallet.plan.planId ? { planId: wallet.plan.planId } : {}),
      },
    },
  );
}

async function writeLedger(userId: string, wallet: Wallet, events: CreditEvent[], extra: LedgerExtra) {
  if (!hasMongoDbConfig() || !events.length) return;
  const balanceAfter = logic.balanceOf(wallet, Date.now()).remaining;
  await CreditLedger.create(
    events.map((event) => ({ userId, ...extra, type: event.type, amount: event.amount, reason: event.reason, description: event.reason, balanceAfter })),
    { ordered: true },
  ).catch((error: unknown) => console.warn('[credits] ledger write failed:', error));
}

type LedgerExtra = { feature?: string; adminId?: string };

async function change<T>(
  userId: string,
  apply: (wallet: Wallet, now: number) => { result: T; events: CreditEvent[] },
  extra: LedgerExtra = {},
) {
  if (hasMongoDbConfig()) await ensurePlanPricing();
  const free = await freeSpec();
  const store = hasMongoDbConfig() ? mongoWalletStore : memoryStore;
  const done = await updateWallet(store, userId, () => walletFromLegacy(userId), (wallet) => {
    const now = Date.now();
    const synced = logic.syncWallet(wallet, free, now);
    const applied = apply(wallet, now);
    return { result: applied.result, events: [...synced, ...applied.events] };
  });
  await writeLedger(userId, done.wallet, done.events, extra);
  await mirrorUser(done.wallet);
  return done;
}

export function summarize(wallet: Wallet) {
  const now = Date.now();
  const balance = logic.balanceOf(wallet, now);
  const { plan } = wallet;
  return {
    ...balance,
    total: balance.remaining + balance.used,
    queued: wallet.queue.map((entry) => entry.spec.slug),
    plan: { slug: plan.slug, planId: plan.planId, paidUntil: plan.paidUntil ? new Date(plan.paidUntil).toISOString() : null, nextGrantAt: new Date(plan.nextGrantAt).toISOString() },
    metadata: { used: wallet.metadataUsed, limit: plan.metadataLimit },
    grants: wallet.grants.map((g) => ({ source: g.source, remaining: g.remaining, expiresAt: g.expiresAt ? new Date(g.expiresAt).toISOString() : null })),
  };
}

export async function getCredits(userId: string) {
  const { wallet } = await change(userId, () => ({ result: null, events: [] }));
  return summarize(wallet);
}

async function unitCost(feature: CreditCostKey) {
  const costs = hasMongoDbConfig()
    ? (await SystemSetting.findOne({ key: CREDIT_COSTS_SETTING }).lean() as { value?: Record<string, unknown> } | null)?.value
    : inMemoryStore.creditCosts;
  const configured = Number(costs?.[feature] ?? DEFAULT_CREDIT_COSTS[feature]);
  return Number.isInteger(configured) && configured >= 0 ? configured : DEFAULT_CREDIT_COSTS[feature];
}

/** Charges for downloading `itemIds`. Throws InsufficientCreditsError without charging anything. */
export async function chargeDownloads(userId: string, feature: CreditCostKey, itemIds: string[]) {
  if (hasMongoDbConfig()) await connectToDatabase();
  const cost = await unitCost(feature);
  const keys = itemIds.map((id) => `${feature}:${id}`);
  const done = await change(
    userId,
    (wallet, now) => {
      const { charged, events } = logic.chargeDownload(wallet, keys, cost, `Download: ${feature.replaceAll('_', ' ')} (${keys.length})`, now);
      return { result: charged, events };
    },
    { feature },
  );
  if (done.result > 0) await rewardReferralFirstDownload(userId).catch((error) => console.warn('[referral] reward failed:', error));
  return { charged: done.result, credits: summarize(done.wallet) };
}

export async function reserveMetadata(userId: string) {
  await change(userId, (wallet, now) => {
    logic.reserveMetadata(wallet, now);
    return { result: null, events: [] };
  });
}

export async function releaseMetadata(userId: string) {
  await change(userId, (wallet) => {
    logic.releaseMetadata(wallet);
    return { result: null, events: [] };
  });
}

export async function activatePlanForUser(
  userId: string,
  input: {
    plan: PlanDoc; monthlyCredits?: number; interval: BillingInterval; sourceKey?: string; adminId?: string;
    /** Admin changes replace the current plan now, even when the new one is cheaper. */
    replace?: boolean;
  },
) {
  const { months, days } = INTERVALS[input.interval];
  const free = input.replace ? await freeSpec() : null;
  const done = await change(
    userId,
    (wallet, now) => {
      if (input.plan.slug === 'free') return { result: null, events: logic.switchToFree(wallet, planSpec(input.plan), now) };
      const reset = free ? logic.switchToFree(wallet, free, now) : [];
      const activated = logic.activatePlan(wallet, { spec: planSpec(input.plan, input.monthlyCredits), months, days, sourceKey: input.sourceKey }, now);
      return { result: null, events: [...reset, ...activated] };
    },
    { adminId: input.adminId },
  );
  return summarize(done.wallet);
}

export async function grantToUser(
  userId: string,
  input: { source: 'topup' | 'bonus' | 'referral'; amount: number; reason: string; sourceKey?: string; adminId?: string },
) {
  const validMs = input.source === 'topup' ? logic.TOPUP_VALID_MS : logic.BONUS_VALID_MS;
  const done = await change(
    userId,
    (wallet, now) => ({ result: null, events: logic.grantCredits(wallet, { ...input, validMs }, now) }),
    { adminId: input.adminId },
  );
  return summarize(done.wallet);
}

export async function removeFromUser(userId: string, amount: number, adminId: string) {
  const done = await change(userId, (wallet, now) => ({ result: null, events: logic.removeCredits(wallet, amount, 'Removed by admin', now) }), { adminId });
  return summarize(done.wallet);
}

export async function resetUserCredits(userId: string, adminId: string) {
  const done = await change(userId, (wallet, now) => ({ result: null, events: logic.resetCredits(wallet, now) }), { adminId });
  return summarize(done.wallet);
}

export const REFERRAL = { signup: 10, purchaseReferrer: 100, purchaseReferee: 50, signupRewardsPerMonth: 10 } as const;

type ReferredUser = { referredBy?: unknown; emailVerified?: boolean };

/** Both sides get a bonus when a verified referred user downloads something for the first time. */
async function rewardReferralFirstDownload(userId: string) {
  if (!hasMongoDbConfig()) return;
  const user = await User.findById(userId).select('referredBy emailVerified').lean() as ReferredUser | null;
  if (!user?.referredBy || !user.emailVerified) return;
  const referrerId = String(user.referredBy);
  // The claim makes this run once per referred user and counts toward the referrer's monthly cap.
  const claimed = await User.updateOne({ _id: userId, referralSignupRewardedAt: null }, { $set: { referralSignupRewardedAt: new Date() } });
  if (!claimed.modifiedCount) return;
  const sourceKey = `referral-signup:${userId}`;
  await grantToUser(userId, { source: 'referral', amount: REFERRAL.signup, reason: 'Referral welcome bonus', sourceKey });
  const recent = await User.countDocuments({ referredBy: referrerId, referralSignupRewardedAt: { $gt: new Date(Date.now() - logic.CYCLE_MS) } });
  if (recent <= REFERRAL.signupRewardsPerMonth) {
    await grantToUser(referrerId, { source: 'referral', amount: REFERRAL.signup, reason: 'A friend joined with your link', sourceKey });
  }
}

/** Bonus for the referred user's first approved purchase. */
export async function rewardReferralPurchase(userId: string, senderNumber: string) {
  if (!hasMongoDbConfig()) return;
  const user = await User.findById(userId).select('referredBy').lean() as ReferredUser | null;
  if (!user?.referredBy) return;
  const referrerId = String(user.referredBy);
  // Same mobile wallet on both accounts means someone referred themselves.
  if (await Payment.exists({ userId: referrerId, senderNumber })) return;
  const sourceKey = `referral-purchase:${userId}`;
  await grantToUser(userId, { source: 'referral', amount: REFERRAL.purchaseReferee, reason: 'Referral purchase bonus', sourceKey });
  await grantToUser(referrerId, { source: 'referral', amount: REFERRAL.purchaseReferrer, reason: 'Your friend bought a plan', sourceKey });
}
