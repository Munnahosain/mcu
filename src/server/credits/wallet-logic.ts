/**
 * Pure credit rules. No database or framework imports, so every rule can be tested directly.
 * All timestamps are epoch milliseconds.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const CYCLE_MS = 30 * DAY_MS;
export const GRACE_MS = 3 * DAY_MS;
export const DOWNLOAD_WINDOW_MS = DAY_MS;
export const FAIR_USE_PER_DAY = 2000;
export const BONUS_VALID_MS = 90 * DAY_MS;
export const TOPUP_VALID_MS = 365 * DAY_MS;

export type GrantSource = 'plan' | 'rollover' | 'topup' | 'bonus' | 'referral';

export interface Grant {
  id: string;
  source: GrantSource;
  amount: number;
  remaining: number;
  createdAt: number;
  expiresAt: number | null;
}

export interface PlanSpec {
  slug: string;
  planId: string | null;
  monthlyCredits: number;
  rolloverCap: number;
  /** null = unlimited (still subject to the daily fair-use limit). */
  metadataLimit: number | null;
}

export interface WalletPlan extends PlanSpec {
  /** null for the free plan. */
  paidUntil: number | null;
  /** Paid cycles that still have to be granted after the current one. */
  cyclesLeft: number;
  nextGrantAt: number;
}

export interface QueuedPlan {
  spec: PlanSpec;
  months: number;
  days: number;
}

export interface Wallet {
  userId: string;
  plan: WalletPlan;
  /** Paid time waiting its turn, biggest plan first. Nothing that was paid for is ever dropped. */
  queue: QueuedPlan[];
  grants: Grant[];
  used: number;
  metadataUsed: number;
  fairUse: { day: number; count: number };
  downloads: { key: string; at: number }[];
  /** Keys of one-time grants already applied (payments, referrals), so nothing is granted twice. */
  applied: string[];
}

export interface CreditEvent {
  type: 'deduct' | 'refund' | 'bonus' | 'monthly_grant' | 'rollover' | 'subscription_purchase' | 'expire' | 'remove' | 'topup' | 'referral';
  amount: number;
  reason: string;
}

export class InsufficientCreditsError extends Error {
  constructor(message = 'You do not have enough credits to use this feature.') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

export class MetadataQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MetadataQuotaError';
  }
}

let grantCounter = 0;
const grantId = (now: number) => `g${now.toString(36)}${(grantCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function addGrant(wallet: Wallet, source: GrantSource, amount: number, now: number, expiresAt: number | null) {
  if (amount <= 0) return;
  wallet.grants.push({ id: grantId(now), source, amount, remaining: amount, createdAt: now, expiresAt });
}

const isLive = (grant: Grant, now: number) => grant.remaining > 0 && (grant.expiresAt === null || grant.expiresAt > now);

export function balanceOf(wallet: Wallet, now: number) {
  let monthly = 0;
  let bonus = 0;
  for (const grant of wallet.grants) {
    if (!isLive(grant, now)) continue;
    if (grant.source === 'plan') monthly += grant.remaining;
    else bonus += grant.remaining;
  }
  return { monthly, bonus, remaining: monthly + bonus, used: wallet.used };
}

/** End of the current cycle's plan credits. The last paid cycle also covers the grace days. */
function cycleExpiry(plan: WalletPlan) {
  if (plan.paidUntil === null) return plan.nextGrantAt;
  return plan.cyclesLeft > 0 ? plan.nextGrantAt : plan.paidUntil + GRACE_MS;
}

/** Replace this cycle's plan credits, carrying unused ones over when the plan allows it. */
function startCycle(wallet: Wallet, startedAt: number, events: CreditEvent[], carryRollover = false) {
  const { plan } = wallet;
  // Carried-over credits last one cycle; a mid-cycle upgrade keeps them.
  const leftover = wallet.grants.filter((g) => g.source === 'plan' || (carryRollover && g.source === 'rollover')).reduce((sum, g) => sum + g.remaining, 0);
  wallet.grants = wallet.grants.filter((g) => g.source !== 'plan' && g.source !== 'rollover');
  const expiresAt = cycleExpiry(plan);
  const rollover = plan.paidUntil === null ? 0 : Math.min(leftover, plan.rolloverCap);
  addGrant(wallet, 'plan', plan.monthlyCredits, startedAt, expiresAt);
  events.push({ type: 'monthly_grant', amount: plan.monthlyCredits, reason: `${plan.slug} plan credits` });
  if (rollover > 0) {
    addGrant(wallet, 'rollover', rollover, startedAt, expiresAt);
    events.push({ type: 'rollover', amount: rollover, reason: 'Unused credits carried over' });
  }
  wallet.metadataUsed = 0;
}

export function freeWalletPlan(spec: PlanSpec, anchor: number): WalletPlan {
  return { ...spec, paidUntil: null, cyclesLeft: 0, nextGrantAt: anchor + CYCLE_MS };
}

/** Brings the wallet up to date: monthly grants, plan expiry, expired credits, old download records. */
export function syncWallet(wallet: Wallet, freeSpec: PlanSpec, now: number): CreditEvent[] {
  const events: CreditEvent[] = [];
  for (let guard = 0; guard < 600; guard++) {
    const { plan } = wallet;
    if (plan.paidUntil !== null) {
      if (plan.cyclesLeft > 0 && now >= plan.nextGrantAt) {
        const startedAt = plan.nextGrantAt;
        plan.cyclesLeft -= 1;
        plan.nextGrantAt += CYCLE_MS;
        startCycle(wallet, startedAt, events);
        continue;
      }
      if (wallet.queue.length && now >= plan.paidUntil) {
        const next = wallet.queue.shift()!;
        const startedAt = plan.paidUntil;
        beginPaidPlan(wallet, next.spec, next.months, next.days, startedAt, events);
        continue;
      }
      if (now >= plan.paidUntil + GRACE_MS) {
        const startedAt = plan.paidUntil + GRACE_MS;
        wallet.plan = freeWalletPlan(freeSpec, startedAt);
        startCycle(wallet, startedAt, events);
        continue;
      }
      break;
    }
    if (now >= plan.nextGrantAt) {
      // Skip whole cycles the user was away for; only the current one matters.
      const periods = Math.floor((now - plan.nextGrantAt) / CYCLE_MS);
      const startedAt = plan.nextGrantAt + periods * CYCLE_MS;
      wallet.plan = freeWalletPlan(freeSpec, startedAt);
      startCycle(wallet, startedAt, events);
      continue;
    }
    break;
  }

  const expired = wallet.grants.filter((g) => !isLive(g, now));
  const lost = expired.reduce((sum, g) => sum + g.remaining, 0);
  if (lost > 0) events.push({ type: 'expire', amount: lost, reason: 'Credits expired' });
  if (expired.length) wallet.grants = wallet.grants.filter((g) => isLive(g, now));
  wallet.downloads = wallet.downloads.filter((d) => now - d.at < DOWNLOAD_WINDOW_MS);
  return events;
}

function beginPaidPlan(wallet: Wallet, spec: PlanSpec, months: number, days: number, now: number, events: CreditEvent[], carryRollover = false) {
  wallet.plan = { ...spec, paidUntil: now + days * DAY_MS, cyclesLeft: months - 1, nextGrantAt: now + CYCLE_MS };
  startCycle(wallet, now, events, carryRollover);
}

function enqueue(wallet: Wallet, entry: QueuedPlan) {
  const same = wallet.queue.find((queued) => queued.spec.slug === entry.spec.slug);
  if (same) {
    same.spec = entry.spec;
    same.months += entry.months;
    same.days += entry.days;
  } else {
    wallet.queue.push(entry);
  }
  wallet.queue.sort((a, b) => b.spec.monthlyCredits - a.spec.monthlyCredits);
}

export function activatePlan(
  wallet: Wallet,
  input: { spec: PlanSpec; months: number; days: number; sourceKey?: string },
  now: number,
): CreditEvent[] {
  const events: CreditEvent[] = [];
  const { spec, months, days, sourceKey } = input;
  if (sourceKey) {
    if (wallet.applied.includes(sourceKey)) return events;
    wallet.applied.push(sourceKey);
  }
  const current = wallet.plan;
  const paidNow = current.paidUntil !== null && current.paidUntil > now;

  if (paidNow && current.slug === spec.slug) {
    // Early renewal: add the new months after the ones already paid for.
    current.paidUntil = current.paidUntil! + days * DAY_MS;
    current.cyclesLeft += months;
    for (const grant of wallet.grants) {
      if ((grant.source === 'plan' || grant.source === 'rollover') && grant.expiresAt !== null) grant.expiresAt = current.nextGrantAt;
    }
    Object.assign(current, spec);
  } else if (paidNow && spec.monthlyCredits < current.monthlyCredits) {
    enqueue(wallet, { spec, months, days });
  } else {
    // New subscription or upgrade: starts now. Old plan credits can roll over.
    if (paidNow && current.cyclesLeft > 0) {
      // Months of the old plan that have not started yet come back after the new one.
      const { paidUntil: _paidUntil, cyclesLeft, nextGrantAt: _nextGrantAt, ...oldSpec } = current;
      enqueue(wallet, { spec: oldSpec, months: cyclesLeft, days: cyclesLeft * 30 });
    }
    // Time already queued for this same plan starts with it.
    const waiting = wallet.queue.find((queued) => queued.spec.slug === spec.slug);
    wallet.queue = wallet.queue.filter((queued) => queued !== waiting);
    beginPaidPlan(wallet, spec, months + (waiting?.months ?? 0), days + (waiting?.days ?? 0), now, events, true);
    wallet.used = 0;
  }
  events.push({ type: 'subscription_purchase', amount: spec.monthlyCredits, reason: `${spec.slug} plan, ${months} month(s)` });
  return events;
}

/** Admin change back to free: drops plan credits, keeps bought and bonus credits. */
export function switchToFree(wallet: Wallet, freeSpec: PlanSpec, now: number): CreditEvent[] {
  const events: CreditEvent[] = [];
  wallet.queue = [];
  wallet.plan = freeWalletPlan(freeSpec, now);
  startCycle(wallet, now, events);
  return events;
}

export function grantCredits(
  wallet: Wallet,
  input: { source: 'topup' | 'bonus' | 'referral'; amount: number; validMs: number; reason: string; sourceKey?: string },
  now: number,
): CreditEvent[] {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Credit amount must be a positive integer.');
  if (input.sourceKey) {
    if (wallet.applied.includes(input.sourceKey)) return [];
    wallet.applied.push(input.sourceKey);
  }
  addGrant(wallet, input.source, input.amount, now, now + input.validMs);
  return [{ type: input.source, amount: input.amount, reason: input.reason }];
}

/** Takes credits from the grants that expire soonest. Throws without changing anything if short. */
function takeCredits(wallet: Wallet, amount: number, now: number) {
  if (balanceOf(wallet, now).remaining < amount) throw new InsufficientCreditsError();
  const order = wallet.grants
    .filter((g) => isLive(g, now))
    .sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || a.createdAt - b.createdAt);
  let left = amount;
  for (const grant of order) {
    if (!left) break;
    const part = Math.min(grant.remaining, left);
    grant.remaining -= part;
    left -= part;
  }
}

export function removeCredits(wallet: Wallet, amount: number, reason: string, now: number): CreditEvent[] {
  takeCredits(wallet, amount, now);
  return [{ type: 'remove', amount, reason }];
}

export function resetCredits(wallet: Wallet, now: number): CreditEvent[] {
  const amount = balanceOf(wallet, now).remaining;
  wallet.grants = [];
  return [{ type: 'remove', amount, reason: 'Credits reset' }];
}

/**
 * One credit (or `unitCost`) per downloaded item. The same item is free for 24 hours.
 * All-or-nothing: a ZIP the user cannot fully pay for is not charged at all.
 */
export function chargeDownload(wallet: Wallet, keys: string[], unitCost: number, reason: string, now: number) {
  const paid = new Set(wallet.downloads.filter((d) => now - d.at < DOWNLOAD_WINDOW_MS).map((d) => d.key));
  const fresh = [...new Set(keys)].filter((key) => !paid.has(key));
  const amount = fresh.length * unitCost;
  const events: CreditEvent[] = [];
  if (amount > 0) {
    takeCredits(wallet, amount, now);
    wallet.used += amount;
    events.push({ type: 'deduct', amount, reason });
  }
  wallet.downloads.push(...fresh.map((key) => ({ key, at: now })));
  return { charged: amount, events };
}

export function reserveMetadata(wallet: Wallet, now: number) {
  const day = Math.floor(now / DAY_MS);
  if (wallet.fairUse.day !== day) wallet.fairUse = { day, count: 0 };
  const limit = wallet.plan.metadataLimit;
  if (limit !== null && wallet.metadataUsed >= limit) {
    throw new MetadataQuotaError(`Your ${limit} metadata files for this month are used up. Upgrade for unlimited metadata.`);
  }
  if (wallet.fairUse.count >= FAIR_USE_PER_DAY) {
    throw new MetadataQuotaError(`Daily fair-use limit of ${FAIR_USE_PER_DAY} files reached. Please continue tomorrow.`);
  }
  wallet.metadataUsed += 1;
  wallet.fairUse.count += 1;
}

export function releaseMetadata(wallet: Wallet) {
  wallet.metadataUsed = Math.max(0, wallet.metadataUsed - 1);
  wallet.fairUse.count = Math.max(0, wallet.fairUse.count - 1);
}

/** Builds a wallet for a user who only has the old `credits.monthly / bonus / used` fields. */
export function createWallet(
  input: {
    userId: string;
    spec: PlanSpec;
    paidUntil: number | null;
    cyclesLeft?: number;
    legacy: { monthly: number; bonus: number; used: number };
  },
  now: number,
): Wallet {
  const { userId, spec, legacy } = input;
  const paid = input.paidUntil !== null && input.paidUntil > now;
  const plan: WalletPlan = paid
    ? { ...spec, paidUntil: input.paidUntil, cyclesLeft: Math.max(0, input.cyclesLeft ?? 0), nextGrantAt: now + CYCLE_MS }
    : freeWalletPlan(spec, now);
  const wallet: Wallet = {
    userId,
    plan,
    queue: [],
    grants: [],
    used: Math.max(0, legacy.used),
    metadataUsed: 0,
    fairUse: { day: 0, count: 0 },
    downloads: [],
    applied: [],
  };
  // Free users never had a monthly refill before, so they start with at least a full cycle.
  const monthly = paid ? legacy.monthly : Math.max(legacy.monthly, spec.monthlyCredits);
  addGrant(wallet, 'plan', Math.max(0, monthly), now, cycleExpiry(plan));
  addGrant(wallet, 'bonus', Math.max(0, legacy.bonus), now, now + TOPUP_VALID_MS);
  return wallet;
}
