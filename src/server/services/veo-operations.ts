import { connectToDatabase } from '@/server/db/mongodb';
import { hasMongoDbConfig } from '@/server/db/database-config';
import { VeoOperation } from '@/server/models/VeoOperation';
import { resolveUserApiKey } from '@/server/services/vision-service';

/** Videos run on the user's own Gemini key. Credits are taken only when a finished video is downloaded. */
export interface VeoOperationRecord {
  operationName: string;
  userId: string;
  status: 'running' | 'succeeded' | 'failed';
}

// Dev / no-database fallback.
const memoryOps = new Map<string, VeoOperationRecord>();

export async function recordVeoOperation(record: Omit<VeoOperationRecord, 'status'>) {
  if (!hasMongoDbConfig()) {
    memoryOps.set(record.operationName, { ...record, status: 'running' });
    return;
  }
  await connectToDatabase();
  await VeoOperation.create({ ...record, status: 'running' });
}

/** Returns the operation only if it belongs to this user. */
export async function getOwnedVeoOperation(operationName: string, userId: string): Promise<VeoOperationRecord | null> {
  if (!operationName || typeof operationName !== 'string') return null;
  if (!hasMongoDbConfig()) {
    const op = memoryOps.get(operationName);
    return op && op.userId === userId ? op : null;
  }
  await connectToDatabase();
  return await VeoOperation.findOne({ operationName, userId }).lean() as VeoOperationRecord | null;
}

export async function markVeoFinished(operationName: string, status: 'succeeded' | 'failed') {
  if (!hasMongoDbConfig()) {
    const op = memoryOps.get(operationName);
    if (op) op.status = status;
    return;
  }
  await VeoOperation.updateOne({ operationName, status: 'running' }, { $set: { status } });
}

export async function resolveVeoApiKey(userId: string) {
  return (await resolveUserApiKey(userId, 'Google Gemini'))?.apiKey || '';
}
