import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authorizationErrorResponse } from '@/server/auth/authorization';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { connectToDatabase } from '@/server/db/mongodb';
import { SupportArticle } from '@/server/models/SupportArticle';

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const user = await requireAuthenticatedUser(req);
    const limited = await enforceRateLimit(req, String(user._id), {
      limit: 20,
      windowMs: 60 * 1000,
      keyPrefix: 'support-article-feedback',
    });
    if (limited) return limited;
    const { slug } = await params;
    const body = await req.json().catch(() => ({}));
    if (body.helpful !== true && body.helpful !== false) return NextResponse.json({ success: false, error: 'Feedback value is required.' }, { status: 400 });
    await connectToDatabase();
    const article = await SupportArticle.findOneAndUpdate({ slug, status: 'published' }, { $inc: body.helpful ? { helpfulCount: 1 } : { notHelpfulCount: 1 } }, { new: true }).select('helpfulCount notHelpfulCount').lean();
    if (!article) return NextResponse.json({ success: false, error: 'Article not found.' }, { status: 404 });
    return NextResponse.json({ success: true, feedback: article });
  } catch (error) { return authorizationErrorResponse(error); }
}
