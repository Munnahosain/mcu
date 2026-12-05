import { connectToDatabase } from './mongodb';
import { User } from '../models/User';
import { Plan } from '../models/Plan';
import { Subscription } from '../models/Subscription';
import { MetadataHistory } from '../models/MetadataHistory';
import { createDevUser, findDevUser, findDevUserById } from '../auth/dev-auth';
import { isDevAuthAllowed } from '../auth/secrets';
import { verifyPassword } from '../auth/hash';
import { hasMongoDbConfig } from './database-config';

export { getDatabaseProvider, hasMongoDbConfig } from './database-config';
export type { DatabaseProvider } from './database-config';

export async function resolveUserActivePlan(user: { _id?: unknown; id?: unknown; planId?: unknown }): Promise<{ name: string; slug: string }> {
  if (!hasMongoDbConfig()) {
    return { name: 'Free', slug: 'free' };
  }
  try {
    await connectToDatabase();
    if (user.planId) {
      const planDoc = await Plan.findById(user.planId).select('name slug').lean();
      if (planDoc && planDoc.name && planDoc.slug) {
        return { name: String(planDoc.name), slug: String(planDoc.slug) };
      }
    }
    const userId = user._id || user.id;
    if (userId) {
      const sub = await Subscription.findOne({
        userId,
        status: { $in: ['active', 'trial', 'pending_payment'] },
      }).sort({ createdAt: -1 }).populate('planId', 'name slug').lean();
      if (sub && sub.planId && typeof sub.planId === 'object' && 'name' in sub.planId && 'slug' in sub.planId) {
        const p = sub.planId as { name: string; slug: string };
        return { name: String(p.name), slug: String(p.slug) };
      }
    }
  } catch {
    // fallback
  }
  return { name: 'Free', slug: 'free' };
}

export async function tryDevLogin(email: string, password: string) {
  if (hasMongoDbConfig() || !isDevAuthAllowed()) {
    return null;
  }

  const devUser = findDevUser(email);
  if (!devUser || !devUser.password || !verifyPassword(password, devUser.password)) {
    return null;
  }

  return { id: devUser.id, name: devUser.name, email: devUser.email };
}

export async function tryDevSignup(name: string, email: string, password: string) {
  if (hasMongoDbConfig() || !isDevAuthAllowed()) {
    return null;
  }

  const devUser = createDevUser(name, email, password);
  return devUser ? { id: devUser.id, name: devUser.name, email: devUser.email } : null;
}

export async function findUserByEmail(email: string) {
  if (!hasMongoDbConfig()) return isDevAuthAllowed() ? findDevUser(email) : null;
  await connectToDatabase();
  return await User.findOne({ email }).lean();
}

export async function findUserById(id: string) {
  if (!hasMongoDbConfig()) return isDevAuthAllowed() ? findDevUserById(id) : null;
  await connectToDatabase();
  return await User.findById(id).lean();
}

export async function createUser({ name, email, password }: { name: string; email: string; password: string }) {
  if (!hasMongoDbConfig()) {
    if (!isDevAuthAllowed()) return null;
    const created = createDevUser(name, email, password);
    return created ? { _id: created.id, name: created.name, email: created.email, password: created.password } : null;
  }

  await connectToDatabase();
  const freePlan = await Plan.findOne({ slug: 'free', active: true }).lean().catch(() => null);
  const initialCredits = Number(freePlan?.monthlyCredits ?? 100);

  return await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password,
    planId: freePlan?._id || null,
    credits: { monthly: initialCredits, bonus: 0, used: 0 },
  });
}

export type HistoryQuery = {
  limit: number;
  /** Cursor of the last item already loaded: `<ISO createdAt>_<id>`. */
  before?: string | null;
  search?: string | null;
  from?: Date | null;
  to?: Date | null;
};

export async function listUserHistory(userId: string, query: HistoryQuery) {
  if (!hasMongoDbConfig()) return { items: [], total: 0, nextCursor: null };
  await connectToDatabase();

  const filter: Record<string, unknown> = { userId };
  const range: Record<string, Date> = {};
  if (query.from) range.$gte = query.from;
  if (query.to) range.$lt = query.to;
  if (query.from || query.to) filter.createdAt = range;
  const term = query.search?.trim().slice(0, 100);
  if (term) {
    const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ filename: pattern }, { title: pattern }, { description: pattern }];
  }

  const [cursorTime, cursorId] = (query.before || '').split('_');
  const cursorDate = new Date(cursorTime);
  const pageFilter = /^[a-f\d]{24}$/i.test(cursorId || '') && !Number.isNaN(cursorDate.getTime())
    ? { $and: [filter, { $or: [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, _id: { $lt: cursorId } }] }] }
    : filter;

  const [rows, total] = await Promise.all([
    MetadataHistory.find(pageFilter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(query.limit + 1)
      .select('filename title description keywords category createdAt')
      .lean(),
    MetadataHistory.countDocuments(filter),
  ]);
  const items = rows.slice(0, query.limit);
  const last = items[items.length - 1];
  const nextCursor = rows.length > query.limit && last
    ? `${new Date(last.createdAt as Date).toISOString()}_${String(last._id)}`
    : null;
  return { items, total, nextCursor };
}

export async function createHistoryItem(input: {
  userId: string;
  filename: string;
  title: string;
  description?: string;
  keywords?: string[];
  category?: string;
}) {
  if (!hasMongoDbConfig()) return null;

  await connectToDatabase();
  return await MetadataHistory.create({
    userId: input.userId,
    filename: input.filename,
    title: input.title,
    description: input.description || '',
    keywords: Array.isArray(input.keywords) ? input.keywords : [],
    category: input.category || '',
  });
}

export async function deleteHistoryItem(id: string, userId: string) {
  if (!hasMongoDbConfig()) return false;
  await connectToDatabase();
  const result = await MetadataHistory.findOneAndDelete({ _id: id, userId });
  return Boolean(result);
}

export async function clearUserHistory(userId: string) {
  if (!hasMongoDbConfig()) return 0;
  await connectToDatabase();
  const result = await MetadataHistory.deleteMany({ userId });
  return result.deletedCount ?? 0;
}

export function normalizeUserRecord(user: Record<string, unknown> | null) {
  if (!user) return null;
  const id = user._id ? String(user._id) : String((user.id ?? '') as string);
  return {
    id,
    name: String(user.name ?? ''),
    email: String(user.email ?? ''),
  };
}

export function normalizeHistoryItem(item: Record<string, unknown> | null) {
  if (!item) return null;
  const keywords = Array.isArray(item.keywords) ? item.keywords.map(String) : [];
  return {
    _id: item._id ? String(item._id) : String((item.id ?? '') as string),
    userId: item.userId ? String(item.userId) : String((item.user_id ?? '') as string),
    filename: String(item.filename ?? ''),
    title: String(item.title ?? ''),
    description: String(item.description ?? ''),
    keywords,
    category: String(item.category ?? ''),
    createdAt: toIsoDate(item.createdAt ?? item.created_at),
  };
}

function toIsoDate(value: unknown) {
  const date = value ? new Date(value as string) : new Date();
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

export function getDatabaseProviderDescription() {
  return 'DATABASE_PROVIDER=mongodb';
}
