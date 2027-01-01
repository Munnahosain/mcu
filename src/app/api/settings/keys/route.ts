import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db/mongodb';
import { ProviderKey } from '@/server/models/ProviderKey';
import { encryptSecret } from '@/server/auth/secret-encryption';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { inMemoryStore } from '@/server/db/in-memory-store';
import crypto from 'node:crypto';
import { Types } from 'mongoose';

import { enforceRateLimit } from '@/server/auth/rate-limit';

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId(req);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const rateLimitError = await enforceRateLimit(req, userId, { limit: 30, windowMs: 60 * 1000, keyPrefix: 'settings-keys-get' });
  if (rateLimitError) return rateLimitError;

  if (!hasMongoDbConfig()) {
    const keys = inMemoryStore.providerKeys.filter(k => k.userId === userId);
    return NextResponse.json({
      success: true,
      keys: keys.map(k => ({
        id: k.id,
        provider: k.provider,
        model: k.model,
        lastFour: k.lastFour,
      })),
    });
  }

  await connectToDatabase();
  const keys = await ProviderKey.find({ userId }).sort({ createdAt: 1 }).lean();
  return NextResponse.json({
    success: true,
    keys: keys.map((item) => ({
      id: String(item._id),
      provider: item.provider,
      model: item.model,
      lastFour: item.lastFour,
      disabled: Boolean(item.disabled),
      cooldownUntil: item.cooldownUntil && new Date(item.cooldownUntil).getTime() > Date.now()
        ? new Date(item.cooldownUntil).toISOString()
        : undefined,
    })),
  });
}

export async function POST(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const rateLimitError = await enforceRateLimit(req, userId, { limit: 20, windowMs: 60 * 1000, keyPrefix: 'settings-keys-post' });
    if (rateLimitError) return rateLimitError;
    const body = await req.json().catch(() => null) as { provider?: unknown; key?: unknown; model?: unknown } | null;
    const provider = typeof body?.provider === 'string' ? body.provider.trim().slice(0, 60) : '';
    const key = typeof body?.key === 'string' ? body.key.trim() : '';
    const model = typeof body?.model === 'string' ? body.model.trim().slice(0, 120) : '';
    if (!provider || !key || key.length > 512) return NextResponse.json({ success: false, error: 'Valid provider and API key are required.' }, { status: 400 });

    if (!hasMongoDbConfig()) {
      const fingerprint = crypto.createHash('sha256').update(key).digest('hex');
      const existing = inMemoryStore.providerKeys.find(k => k.userId === userId && k.provider === provider && k.fingerprint === fingerprint);
      if (existing) {
        return NextResponse.json({ success: true, key: { id: existing.id, provider, lastFour: existing.lastFour, model: existing.model } });
      }
      const id = crypto.randomUUID();
      const newKey = {
        id,
        userId,
        provider,
        model,
        lastFour: key.slice(-4),
        encryptedKey: encryptSecret(key),
        fingerprint,
        createdAt: new Date().toISOString(),
      };
      inMemoryStore.providerKeys.push(newKey);
      return NextResponse.json({ success: true, key: { id, provider, lastFour: newKey.lastFour, model: newKey.model } });
    }

    await connectToDatabase();
    const encryptedKey = encryptSecret(key);
    const fingerprint = crypto.createHash('sha256').update(key).digest('hex');
    const saved = await ProviderKey.findOneAndUpdate(
      { userId, provider, fingerprint },
      { userId, provider, encryptedKey, fingerprint, lastFour: key.slice(-4), model, disabled: false, cooldownUntil: null, lastError: '' },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    return NextResponse.json({ success: true, key: { id: String(saved._id), provider: saved.provider, lastFour: saved.lastFour, model: saved.model } });
  } catch (error) {
    console.error('Provider key save error:', error);
    return NextResponse.json({ success: false, error: 'Could not save API key.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const rateLimitError = await enforceRateLimit(req, userId, { limit: 30, windowMs: 60 * 1000, keyPrefix: 'settings-keys-delete' });
    if (rateLimitError) return rateLimitError;
    const body = await req.json().catch(() => ({})) as { id?: unknown };
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) return NextResponse.json({ success: false, error: 'Key id is required.' }, { status: 400 });
    if (hasMongoDbConfig() && !Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: 'Invalid key id.' }, { status: 400 });
    }

    if (!hasMongoDbConfig()) {
      inMemoryStore.providerKeys = inMemoryStore.providerKeys.filter(k => k.id !== id || k.userId !== userId);
      return NextResponse.json({ success: true });
    }

    await connectToDatabase();
    await ProviderKey.deleteOne({ _id: id, userId });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Provider key delete error:', error);
    return NextResponse.json({ success: false, error: 'Could not delete API key.' }, { status: 500 });
  }
}