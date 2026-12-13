import { randomBytes } from 'node:crypto';
import { connectToDatabase } from '@/server/db/mongodb';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { CreditLedger } from '@/server/models/CreditLedger';
import { User } from '@/server/models/User';
import { REFERRAL } from '@/server/services/credit-service';

export const REFERRAL_COOKIE = 'mcu_ref';
const CODE_PATTERN = /^[a-z0-9]{8}$/;

export function referralCodeFrom(req: Request) {
  const match = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${REFERRAL_COOKIE}=([a-z0-9]{8})(?:;|$)`));
  return match?.[1] ?? null;
}

/** Remembers who invited a brand new account. A bad or unknown code is ignored. */
export async function attachReferrer(userId: string, code: string | null) {
  if (!hasMongoDbConfig() || !code || !CODE_PATTERN.test(code)) return;
  await connectToDatabase();
  const referrer = await User.findOne({ referralCode: code }).select('_id').lean() as { _id: unknown } | null;
  if (!referrer || String(referrer._id) === userId) return;
  await User.updateOne({ _id: userId, referredBy: null }, { $set: { referredBy: referrer._id } });
}

async function ensureCode(userId: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const user = await User.findById(userId).select('referralCode').lean() as { referralCode?: string } | null;
    if (!user) throw new Error('USER_NOT_FOUND');
    if (user.referralCode) return user.referralCode;
    const code = randomBytes(4).toString('hex');
    // A duplicate code fails on the unique index and is simply retried.
    await User.updateOne({ _id: userId, referralCode: null }, { $set: { referralCode: code } }).catch(() => null);
  }
  throw new Error('Could not create a referral code.');
}

export async function getReferralSummary(userId: string) {
  if (!hasMongoDbConfig()) return null;
  await connectToDatabase();
  const code = await ensureCode(userId);
  const [invited, rewards] = await Promise.all([
    User.countDocuments({ referredBy: userId }),
    CreditLedger.find({ userId, type: 'referral' }).select('amount').lean() as Promise<{ amount?: number }[]>,
  ]);
  return { code, invited, earned: rewards.reduce((sum, row) => sum + Number(row.amount ?? 0), 0), rewards: REFERRAL };
}
