import { NextResponse } from 'next/server';
import { requireAdmin, authorizationErrorResponse } from '@/server/auth/authorization';
import { getTicketList } from '@/src/app/api/admin/support/tickets/list-utils';

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const url = new URL(req.url);
    const status = url.searchParams.get('status');
    const priority = url.searchParams.get('priority');
    const search = url.searchParams.get('search')?.trim().slice(0, 100) || '';

    const result = await getTicketList(
      { status, priority, search: search || undefined },
      Math.max(1, Number(url.searchParams.get('page') || '1')),
      [20, 50, 100].includes(Number(url.searchParams.get('limit'))) ? Number(url.searchParams.get('limit')) : 20
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) { return authorizationErrorResponse(error); }
}
