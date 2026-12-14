import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/server/db/mongodb';
import { Payment } from '@/server/models/Payment';
import { PaymentSettings } from '@/server/models/PaymentSettings';
import { Plan, OFFICIAL_PLANS_SEED } from '@/server/models/Plan';
import { activatePlanForUser, grantToUser, rewardReferralPurchase } from '@/server/services/credit-service';
import { INTERVALS, parseInterval } from '@/server/credits/pricing';
import { Subscription } from '@/server/models/Subscription';
import { AuditLog } from '@/server/models/AuditLog';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { inMemoryStore } from '@/server/db/in-memory-store';

export type PaymentProvider = 'bkash' | 'nagad' | 'rocket' | 'upay';

export interface ProviderValidationRule {
  key: PaymentProvider;
  name: string;
  txIdPattern: RegExp;
  txIdLengthHint: string;
  txIdExample: string;
  senderPattern: RegExp;
  senderPlaceholder: string;
  senderHint: string;
  defaultInstructions: string;
}

export const PROVIDER_RULES: Record<PaymentProvider, ProviderValidationRule> = {
  bkash: {
    key: 'bkash',
    name: 'bKash',
    txIdPattern: /^[0-9A-Z]{10}$/,
    txIdLengthHint: 'Exactly 10 uppercase letters/numbers',
    txIdExample: 'BL67X9K2MQ',
    senderPattern: /^(?:\+?88)?01[3-9]\d{8}$/,
    senderPlaceholder: '017XXXXXXXX',
    senderHint: 'Valid 11-digit bKash mobile number',
    defaultInstructions: 'Send money / payment to the bKash Merchant or Personal number, then enter your 10-character Transaction ID (TrxID).',
  },
  nagad: {
    key: 'nagad',
    name: 'Nagad',
    txIdPattern: /^[0-9A-Z]{8}$/,
    txIdLengthHint: 'Exactly 8 uppercase letters/numbers',
    txIdExample: '71F8ABCD',
    senderPattern: /^(?:\+?88)?01[3-9]\d{8}$/,
    senderPlaceholder: '01XXXXXXXXX',
    senderHint: 'Valid 11-digit Nagad mobile number',
    defaultInstructions: 'Send money to the Nagad number, then submit your 8-character Transaction ID (TrxID).',
  },
  rocket: {
    key: 'rocket',
    name: 'Rocket',
    txIdPattern: /^[0-9A-Z]{10,12}$/,
    txIdLengthHint: '10 to 12 digits/alphanumeric characters',
    txIdExample: '2837482910',
    senderPattern: /^(?:\+?88)?01[3-9]\d{8,9}$/,
    senderPlaceholder: '01XXXXXXXXXX',
    senderHint: 'Valid 11 or 12 digit Rocket account number',
    defaultInstructions: 'Send money to the Rocket account number, then submit your 10-12 digit Transaction ID (TrxID).',
  },
  upay: {
    key: 'upay',
    name: 'Upay',
    txIdPattern: /^[0-9A-Z]{10}$/,
    txIdLengthHint: 'Exactly 10 alphanumeric characters',
    txIdExample: 'UP12345678',
    senderPattern: /^(?:\+?88)?01[3-9]\d{8}$/,
    senderPlaceholder: '01XXXXXXXXX',
    senderHint: 'Valid 11-digit Upay mobile number',
    defaultInstructions: 'Send money to the Upay number, then submit your 10-character Transaction ID (TrxID).',
  },
};

export function validateTransactionId(value: string, provider: PaymentProvider = 'bkash'): { valid: boolean; normalized: string; error?: string } {
  const normalized = value.trim().replace(/\s+/g, '').toUpperCase();
  const rule = PROVIDER_RULES[provider] || PROVIDER_RULES.bkash;
  if (!rule.txIdPattern.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: `Invalid ${rule.name} Transaction ID. Expected ${rule.txIdLengthHint} (e.g. ${rule.txIdExample}).`,
    };
  }
  return { valid: true, normalized };
}

export function validateSenderMobile(value: string, provider: PaymentProvider = 'bkash'): { valid: boolean; normalized: string; error?: string } {
  const compact = value.trim().replace(/[\s-]/g, '');
  const rule = PROVIDER_RULES[provider] || PROVIDER_RULES.bkash;
  if (!rule.senderPattern.test(compact)) {
    return {
      valid: false,
      normalized: compact,
      error: `Please enter a valid Bangladesh mobile number for ${rule.name} (e.g. ${rule.senderPlaceholder}).`,
    };
  }
  let formatted = compact;
  if (formatted.startsWith('+88')) formatted = formatted.slice(3);
  else if (formatted.startsWith('88')) formatted = formatted.slice(2);
  return { valid: true, normalized: formatted };
}

export function normalizeBangladeshMobile(value: string) {
  const res = validateSenderMobile(value, 'bkash');
  return res.valid ? res.normalized : null;
}

export function normalizeTransactionId(value: string) {
  const res = validateTransactionId(value, 'bkash');
  return res.valid ? res.normalized : null;
}

export function sanitizeText(value: string, maxLength: number) {
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

export async function getPaymentSettings(requestedProvider?: string) {
  const provider = (requestedProvider && ['bkash', 'nagad', 'rocket', 'upay'].includes(requestedProvider.toLowerCase()))
    ? requestedProvider.toLowerCase() as PaymentProvider
    : null;

  if (!hasMongoDbConfig()) {
    return inMemoryStore.paymentSettings;
  }
  await connectToDatabase();
  
  if (provider) {
    let settings = await PaymentSettings.findOne({ provider }).lean();
    if (!settings) {
      settings = await PaymentSettings.create({
        provider,
        paymentMethod: 'manual',
        enabled: false,
        accountNumber: '',
        accountType: 'merchant',
        instructions: PROVIDER_RULES[provider]?.defaultInstructions || '',
      });
    }
    return settings;
  }

  // Find first enabled provider or fallback to bkash
  const enabledSettings = await PaymentSettings.findOne({ enabled: true }).lean();
  if (enabledSettings) return enabledSettings;

  return PaymentSettings.findOneAndUpdate(
    { provider: 'bkash' },
    { $setOnInsert: { provider: 'bkash', paymentMethod: 'manual', enabled: false, accountNumber: '', accountType: 'merchant', instructions: PROVIDER_RULES.bkash.defaultInstructions } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
}

export async function getBkashSettings() {
  return getPaymentSettings('bkash');
}

type ApprovablePayment = {
  _id: unknown;
  paymentId: string;
  userId: unknown;
  planId?: unknown;
  kind?: string;
  amount: number;
  currency: string;
  provider?: string;
  senderNumber: string;
  planSnapshot: { name: string; credits: number; billingInterval?: string };
};

/** Puts what was bought into the buyer's wallet. Safe to repeat: the payment id is applied only once. */
async function deliverPurchase(payment: ApprovablePayment, adminId: string) {
  const userId = String(payment.userId);
  const sourceKey = `payment:${String(payment._id)}`;
  if (payment.kind === 'credits') {
    const credits = await grantToUser(userId, { source: 'topup', amount: payment.planSnapshot.credits, reason: `Bought ${payment.planSnapshot.name}`, sourceKey, adminId });
    return { credits: credits.remaining, expiresAt: null };
  }

  const plan = await Plan.findById(payment.planId).lean();
  if (!plan) throw new Error('PLAN_NOT_FOUND');
  const interval = parseInterval(payment.planSnapshot.billingInterval);
  const credits = await activatePlanForUser(userId, { plan, monthlyCredits: payment.planSnapshot.credits, interval, sourceKey, adminId });

  // A cheaper plan bought during a paid period starts after it, so the current record stays active.
  const queued = credits.plan.slug !== plan.slug && credits.queued.includes(String(plan.slug));
  const now = new Date();
  const paidUntil = credits.plan.paidUntil ? new Date(credits.plan.paidUntil) : now;
  const start = queued ? paidUntil : now;
  const end = queued ? new Date(paidUntil.getTime() + INTERVALS[interval].days * 86400000) : paidUntil;
  if (!queued) {
    await Subscription.updateMany(
      { userId, status: { $in: ['active', 'trial'] } },
      { $set: { status: 'cancelled', autoRenew: false, cancelledAt: now } },
    );
  }
  await Subscription.create({
    userId, planId: payment.planId, status: 'active', billingInterval: interval,
    amount: payment.amount, currency: payment.currency, startedAt: now, currentPeriodStart: start,
    currentPeriodEnd: end, expiresAt: end, provider: payment.provider || 'manual', providerPaymentId: payment.paymentId,
    autoRenew: false, monthlyCredits: payment.planSnapshot.credits, lastCreditRefillAt: now,
  });
  return { credits: credits.remaining, expiresAt: end.toISOString() };
}

export async function approvePayment(paymentObjectId: string, adminId: string, request: Request) {
  if (!hasMongoDbConfig()) {
    const payment = inMemoryStore.payments.find(p => p._id === paymentObjectId);
    if (!payment) throw new Error('PAYMENT_NOT_FOUND');
    if (payment.status !== 'pending') throw new Error('PAYMENT_ALREADY_PROCESSED');
    const userId = payment.userId._id;
    const sourceKey = `payment:${payment._id}`;
    const seed = OFFICIAL_PLANS_SEED.find(p => p.slug === payment.planId);
    const credits = payment.kind === 'credits'
      ? await grantToUser(userId, { source: 'topup', amount: Number(payment.credits), reason: 'Bought credits', sourceKey, adminId })
      : await activatePlanForUser(userId, { plan: seed ?? OFFICIAL_PLANS_SEED[1], interval: parseInterval(payment.billingInterval), sourceKey, adminId });
    payment.status = 'approved';
    return { paymentId: payment.paymentId, amount: payment.amount, credits: credits.remaining, expiresAt: credits.plan.paidUntil };
  }

  await connectToDatabase();

  // Accept either the Mongo id or the human payment id; never pass an invalid ObjectId to a query (CastError → 500).
  if (!mongoose.Types.ObjectId.isValid(paymentObjectId)) {
    const byPaymentId = await Payment.findOne({ paymentId: paymentObjectId }).select('_id').lean() as { _id: unknown } | null;
    if (!byPaymentId) throw new Error('PAYMENT_NOT_FOUND');
    paymentObjectId = String(byPaymentId._id);
  }

  const now = new Date();
  // Claim the payment atomically: only one approver can move it out of 'pending'.
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentObjectId, status: 'pending' },
    { $set: { status: 'approved', reviewedAt: now, reviewedBy: adminId, approvedAt: now } },
    { new: true },
  ) as ApprovablePayment | null;
  if (!payment) {
    const existing = await Payment.findById(paymentObjectId).select('status') as { status?: string } | null;
    if (!existing) throw new Error('PAYMENT_NOT_FOUND');
    throw new Error(existing.status === 'approved' ? 'PAYMENT_ALREADY_APPROVED' : 'PAYMENT_ALREADY_PROCESSED');
  }

  let delivered: { credits: number; expiresAt: string | null };
  try {
    delivered = await deliverPurchase(payment, adminId);
  } catch (error) {
    // Undo the claim so the payment can be approved again.
    await Payment.updateOne(
      { _id: paymentObjectId, status: 'approved', reviewedBy: adminId },
      { $set: { status: 'pending' }, $unset: { reviewedAt: '', reviewedBy: '', approvedAt: '' } },
    ).catch((revertError) => console.error('[payments] could not revert approval claim:', revertError));
    throw error;
  }

  await AuditLog.create({ actorId: adminId, actorRole: 'admin', action: 'PAYMENT_APPROVED', targetUserId: payment.userId, metadata: { paymentId: payment.paymentId, amount: payment.amount, planId: payment.planId ? String(payment.planId) : null }, ip: request.headers.get('x-forwarded-for') || '', userAgent: request.headers.get('user-agent') || '' })
    .catch((error: unknown) => console.warn('[payments] audit log failed:', error));
  // Only plan purchases earn a referral bonus; small credit packs would be cheap to farm.
  if (payment.kind !== 'credits') {
    await rewardReferralPurchase(String(payment.userId), payment.senderNumber)
      .catch((error) => console.warn('[referral] purchase reward failed:', error));
  }
  return { paymentId: payment.paymentId, amount: payment.amount, ...delivered };
}

export function createPaymentId() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `MCUPAY-${date}-${randomBytes(3).toString('hex').toUpperCase()}`;
}
