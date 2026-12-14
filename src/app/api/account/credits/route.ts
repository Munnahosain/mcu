import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authorizationErrorResponse } from '@/server/auth/authorization';
import { connectToDatabase } from '@/server/db/mongodb';
import { Plan } from '@/server/models/Plan';
import { chargeDownloads, getCredits, InsufficientCreditsError } from '@/server/services/credit-service';
import { CREDIT_COST_KEYS, type CreditCostKey } from '@/server/services/credit-costs';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { getFeatureFlagDenial } from '@/server/services/feature-flag-service';

export async function GET(req: Request) {
  try {
    const user = await requireAuthenticatedUser(req);
    const credits = await getCredits(String(user._id));

    const paid = credits.plan.paidUntil !== null;
    let plan: unknown = credits.plan.planId;
    if (paid && hasMongoDbConfig() && credits.plan.planId) {
      await connectToDatabase();
      plan = await Plan.findById(credits.plan.planId).select('name slug monthlyCredits billingInterval').lean();
    }

    return NextResponse.json({
      success: true,
      credits,
      plan: credits.plan.planId ?? credits.plan.slug,
      subscription: paid ? { status: 'active', expiresAt: credits.plan.paidUntil, provider: 'manual', plan } : null,
    });
  } catch (error) {
    return authorizationErrorResponse(error);
  }
}

/** Takes credits for downloads: `items` identifies each file, so a repeat within 24 hours is free. */
export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));

    const feature = typeof body.feature === 'string' ? body.feature as CreditCostKey : '' as CreditCostKey;
    // veo_video is charged by the server when the file is downloaded.
    if (!CREDIT_COST_KEYS.includes(feature) || feature === 'veo_video') {
      return NextResponse.json({ success: false, error: 'Invalid metered feature.' }, { status: 400 });
    }
    const items: unknown[] = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > 1000 || !items.every((item) => typeof item === 'string' && item.length > 0 && item.length <= 200)) {
      return NextResponse.json({ success: false, error: 'Between 1 and 1000 download items are required.' }, { status: 400 });
    }

    const legacyKey = feature === 'background_removal' ? 'bg_remover' : undefined;
    const featureDenial = await getFeatureFlagDenial(user._id.toString(), feature, feature.replaceAll('_', ' '), legacyKey);
    if (featureDenial) return NextResponse.json({ success: false, error: featureDenial }, { status: 403 });
    if (feature === 'splitter_export') {
      const splitterDenial = await getFeatureFlagDenial(user._id.toString(), 'vector_splitter', 'Vector splitter');
      if (splitterDenial) return NextResponse.json({ success: false, error: splitterDenial }, { status: 403 });
    }

    const { charged, credits } = await chargeDownloads(String(user._id), feature, items as string[]);
    return NextResponse.json({ success: true, charged, credits });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 402 });
    }
    return authorizationErrorResponse(error);
  }
}
