import { NextResponse } from 'next/server';
import { hasMongoDbConfig, listUserHistory, normalizeHistoryItem } from '@/server/db/database';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';

export async function GET(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req);

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 400 }
      );
    }

    if (!hasMongoDbConfig()) {
      return NextResponse.json(
        { success: false, error: 'MongoDB is not configured. Set MONGODB_URI.' },
        { status: 500 }
      );
    }

    const params = new URL(req.url).searchParams;
    const parseDate = (value: string | null) => {
      const date = value ? new Date(value) : null;
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
    };
    const limit = Math.min(200, Math.max(1, Math.floor(Number(params.get('limit')) || 50)));
    const { items, total, nextCursor } = await listUserHistory(userId, {
      limit,
      before: params.get('before'),
      search: params.get('q'),
      from: parseDate(params.get('from')),
      to: parseDate(params.get('to')),
    });
    return NextResponse.json({
      success: true,
      history: items.map((item) => normalizeHistoryItem(item as unknown as Record<string, unknown>)),
      total,
      nextCursor,
    });
  } catch (error: unknown) {
    console.error('History list fetch error:', error);
    const message = error instanceof Error ? error.message : 'Something went wrong while fetching history';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
