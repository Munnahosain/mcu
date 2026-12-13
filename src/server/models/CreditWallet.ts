import { Schema, model, models } from 'mongoose';

/** All of one user's credit state in a single document, so every change is atomic. */
const CreditWalletSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    version: { type: Number, required: true, default: 1 },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true, minimize: false },
);

export const CreditWallet = models.CreditWallet || model('CreditWallet', CreditWalletSchema);
