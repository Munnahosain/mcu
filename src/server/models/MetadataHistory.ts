import { Schema, model, models } from 'mongoose';

const MetadataHistorySchema = new Schema({
  legacyId: {
    type: String,
    index: true,
    sparse: true,
  },
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  filename: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
  },
  keywords: {
    type: [String],
    default: [],
  },
  category: {
    type: String,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Serves the per-user, newest-first history pages without scanning the collection.
MetadataHistorySchema.index({ userId: 1, createdAt: -1, _id: -1 });

export const MetadataHistory = models.MetadataHistory || model('MetadataHistory', MetadataHistorySchema);
