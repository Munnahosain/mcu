import { NextResponse } from 'next/server';
import { createHistoryItem, hasMongoDbConfig, normalizeHistoryItem } from '@/server/db/database';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';

export async function POST(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const filename = typeof body?.filename === 'string' ? body.filename.trim().slice(0, 260) : '';
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 300) : '';
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 2000) : '';
    const category = typeof body?.category === 'string' ? body.category.trim().slice(0, 120) : '';
    const keywords = Array.isArray(body?.keywords)
      ? body.keywords
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 100)
      : [];

    if (!filename || !title) {
      return NextResponse.json(
        { success: false, error: 'Filename and title are required' },
        { status: 400 }
      );
    }

    if (!hasMongoDbConfig()) {
      return NextResponse.json(
        { success: false, error: 'MongoDB is not configured. Set MONGODB_URI.' },
        { status: 500 }
      );
    }

    const historyItem = await createHistoryItem({ userId, filename, title, description, keywords, category });
    if (!historyItem) {
      return NextResponse.json(
        { success: false, error: 'Unable to save history item' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      historyItem: normalizeHistoryItem(historyItem),
    });
  } catch (error: unknown) {
    console.error('History save error:', error);
    return NextResponse.json(
      { success: false, error: 'Something went wrong while saving history' },
      { status: 500 }
    );
  }
}
