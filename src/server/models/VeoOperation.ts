import { Schema, model, models } from 'mongoose';

/** Ties a Veo long-running operation to the user who started it, for ownership checks. */
const VeoOperationSchema = new Schema(
  {
    operationName: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    status: { type: String, enum: ['running', 'succeeded', 'failed'], default: 'running' },
  },
  { timestamps: true }
);

export const VeoOperation = models.VeoOperation || model('VeoOperation', VeoOperationSchema);
