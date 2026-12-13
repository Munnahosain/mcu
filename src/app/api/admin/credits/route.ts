import { NextResponse } from 'next/server';
import { requireAdmin, authorizationErrorResponse } from '@/server/auth/authorization';
import { connectToDatabase } from '@/server/db/mongodb';
import { SystemSetting } from '@/server/models/SystemSetting';
import { User } from '@/server/models/User';
import { grantToUser, InsufficientCreditsError, removeFromUser } from '@/server/services/credit-service';
import { Types } from 'mongoose';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { inMemoryStore } from '@/server/db/in-memory-store';
import { findDevUserById } from '@/server/auth/dev-auth';
import { CREDIT_COST_KEYS, CREDIT_COSTS_SETTING, DEFAULT_CREDIT_COSTS, MAX_CREDIT_COST } from '@/server/services/credit-costs';

function validateCreditCosts(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Credit costs must be an object.' };
  }

  const entries = Object.entries(input);
  const unknownKey = entries.find(([key]) => !CREDIT_COST_KEYS.includes(key as keyof typeof DEFAULT_CREDIT_COSTS));
  if (unknownKey) return { error: `Unsupported credit cost key: ${unknownKey[0]}.` };

  const costs: Record<string, number> = {};
  for (const [key, value] of entries) {
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0 || amount > MAX_CREDIT_COST) {
      return { error: `${key} must be a whole number between 0 and ${MAX_CREDIT_COST}.` };
    }
    costs[key] = amount;
  }
  return { costs };
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);

    if (!hasMongoDbConfig()) {
      return NextResponse.json({
        success: true,
        creditCosts: { ...DEFAULT_CREDIT_COSTS, ...inMemoryStore.creditCosts },
      });
    }

    await connectToDatabase();

    const setting = await SystemSetting.findOne({ key: CREDIT_COSTS_SETTING }).lean();
    const creditCosts = { ...DEFAULT_CREDIT_COSTS, ...(setting?.value as Record<string, unknown> || {}) };

    return NextResponse.json({
      success: true,
      creditCosts,
    });
  } catch (error) {
    return authorizationErrorResponse(error);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAdmin(req);
    const body = await req.json().catch(() => ({}));

    if (body.action === 'adjust_user') {
      const { userId, reason } = body;
      const amount = Number(body.amount);
      if (typeof userId !== 'string' || !userId || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_CREDIT_COST) {
        return NextResponse.json({ success: false, error: 'Valid userId and non-zero whole amount are required.' }, { status: 400 });
      }
      let email = findDevUserById(userId)?.email;
      if (hasMongoDbConfig()) {
        await connectToDatabase();
        const user = Types.ObjectId.isValid(userId) ? await User.findById(userId).select('email').lean() as { email?: string } | null : null;
        if (!user) return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
        email = user.email;
      }
      let balance: number;
      try {
        const credits = amount > 0
          ? await grantToUser(userId, { source: 'bonus', amount, reason: String(reason || 'Admin credit grant').slice(0, 300), adminId: String(actor._id) })
          : await removeFromUser(userId, -amount, String(actor._id));
        balance = credits.remaining;
      } catch (error) {
        if (error instanceof InsufficientCreditsError) return NextResponse.json({ success: false, error: 'User does not have enough credits.' }, { status: 409 });
        throw error;
      }
      return NextResponse.json({
        success: true,
        message: `Successfully adjusted credits by ${amount > 0 ? `+${amount}` : amount}.`,
        user: { id: userId, email, balance },
      });
    }

    if (!hasMongoDbConfig()) {
      if (body.creditCosts !== undefined) {
        const validation = validateCreditCosts(body.creditCosts);
        if (validation.error) return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
        Object.assign(inMemoryStore.creditCosts, validation.costs);
        return NextResponse.json({
          success: true,
          message: 'Credit costs updated successfully.',
          creditCosts: { ...DEFAULT_CREDIT_COSTS, ...inMemoryStore.creditCosts },
        });
      }
      return NextResponse.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
    }

    await connectToDatabase();

    // Save credit costs configuration
    if (body.creditCosts !== undefined) {
      const validation = validateCreditCosts(body.creditCosts);
      if (validation.error) return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
      const existing = await SystemSetting.findOne({ key: CREDIT_COSTS_SETTING }).lean();
      const updated = await SystemSetting.findOneAndUpdate(
        { key: CREDIT_COSTS_SETTING },
        {
          $set: {
            key: CREDIT_COSTS_SETTING,
            value: { ...DEFAULT_CREDIT_COSTS, ...(existing?.value as Record<string, unknown> || {}), ...validation.costs },
            updatedBy: actor._id,
          },
        },
        { upsert: true, new: true }
      ).lean();

      return NextResponse.json({
        success: true,
        message: 'Credit costs updated successfully.',
        creditCosts: updated?.value,
      });
    }

    return NextResponse.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
  } catch (error) {
    return authorizationErrorResponse(error);
  }
}
