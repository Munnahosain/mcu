import { NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { requireRole, authorizationErrorResponse } from '@/server/auth/authorization';
import { connectToDatabase } from '@/server/db/mongodb';
import { AuditLog } from '@/server/models/AuditLog';
import { User } from '@/server/models/User';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { findDevUserById } from '@/server/auth/dev-auth';
import { grantToUser, InsufficientCreditsError, removeFromUser, resetUserCredits } from '@/server/services/credit-service';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const actor = await requireRole(req, ['super_admin', 'admin']);
    const { id } = await context.params;

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const amount = Number(body.amount);
    if (!['add', 'remove', 'reset'].includes(action)) return NextResponse.json({ success: false, error: 'Invalid credit action.' }, { status: 400 });
    if (action !== 'reset' && (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000)) return NextResponse.json({ success: false, error: 'Amount must be a positive whole number.' }, { status: 400 });

    const mongo = hasMongoDbConfig();
    if (mongo) {
      if (!Types.ObjectId.isValid(id)) return NextResponse.json({ success: false, error: 'Invalid user id.' }, { status: 400 });
      await connectToDatabase();
      if (!(await User.exists({ _id: id }))) return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    } else if (!findDevUserById(id)) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    const adminId = String(actor._id);
    if (action === 'add') await grantToUser(id, { source: 'bonus', amount, reason: 'Added by admin', adminId });
    else if (action === 'remove') await removeFromUser(id, amount, adminId);
    else await resetUserCredits(id, adminId);

    if (!mongo) {
      const devUser = findDevUserById(id)!;
      return NextResponse.json({ success: true, user: { ...devUser, _id: devUser.id } });
    }
    await AuditLog.create({ actorId: actor._id, actorRole: actor.role, action: action === 'add' ? 'ADD_CREDITS' : action === 'remove' ? 'REMOVE_CREDITS' : 'RESET_CREDITS', targetUserId: id, metadata: { amount: action === 'reset' ? 0 : amount, action }, ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '', userAgent: req.headers.get('user-agent') || '' });
    const updated = await User.findById(id).select('-password').lean() as { _id: unknown } | null;
    return NextResponse.json({ success: true, user: updated ? { ...updated, _id: String(updated._id) } : null });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) return NextResponse.json({ success: false, error: 'User does not have enough credits.' }, { status: 409 });
    return authorizationErrorResponse(error);
  }
}
