import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authorizationErrorResponse } from '@/server/auth/authorization';
import { getCredits } from '@/server/services/credit-service';

/**
 * Free is what every account already has, so choosing it changes no credits.
 * Paid plans are bought through /api/payments and verified by an admin.
 */
export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));
    const planSlug = typeof body.planSlug === 'string' ? body.planSlug.trim().toLowerCase() : '';

    if (body.action !== 'activate_free' && planSlug !== 'free') {
      return NextResponse.json(
        { success: false, error: 'Paid plans use manual bKash payment verification. Submit the payment from the pricing checkout.' },
        { status: 410 },
      );
    }

    const credits = await getCredits(String(user._id));
    if (credits.plan.slug !== 'free' && credits.plan.paidUntil) {
      return NextResponse.json(
        { success: false, error: `Your paid plan is active until ${credits.plan.paidUntil.slice(0, 10)}. It moves to Free on its own after that.` },
        { status: 409 },
      );
    }
    return NextResponse.json({
      success: true,
      message: 'You are on the Free plan.',
      plan: { name: 'Free', slug: 'free', credits: credits.remaining },
    });
  } catch (error) {
    return authorizationErrorResponse(error);
  }
}
