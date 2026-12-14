import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authorizationErrorResponse } from '@/server/auth/authorization';
import { getReferralSummary } from '@/server/services/referral-service';

export async function GET(req: Request) {
  try {
    const user = await requireAuthenticatedUser(req);
    return NextResponse.json({ success: true, referral: await getReferralSummary(String(user._id)) });
  } catch (error) {
    return authorizationErrorResponse(error);
  }
}
