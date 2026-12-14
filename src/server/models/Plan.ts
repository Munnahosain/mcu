import { OFFICIAL_PLANS_SEED } from '@/server/credits/plan-seed';
import { Schema, model, models } from 'mongoose';

export interface IPlan {
  _id: string;
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  halfYearlyPrice?: number;
  metadataLimit?: number;
  price: number;
  currency: string;
  monthlyCredits: number;
  batchLimit: number;
  bgRemovalLimit: number;
  validityDays: number;
  billingInterval: 'month' | 'year';
  creditRolloverEnabled: boolean;
  maxRolloverCredits: number;
  activeDeviceLimit: number;
  priorityLevel: 'standard' | 'high' | 'maximum';
  badgeText?: string;
  isPopular: boolean;
  ctaText: string;
  ctaAction?: string;
  features: string[];
  sortOrder: number;
  active: boolean;
  isPublic: boolean;
  limits?: {
    metadata?: number;
    backgroundRemoval?: number;
    threeDGeneration?: number;
    imageUploads?: number;
    apiRequests?: number;
    storageMB?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

const PlanSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    monthlyPrice: { type: Number, required: true, min: 0, default: 0 },
    yearlyPrice: { type: Number, required: true, min: 0, default: 0 },
    halfYearlyPrice: { type: Number, min: 0, default: 0 },
    /** Metadata files per month; 0 = unlimited. */
    metadataLimit: { type: Number, min: 0, default: 0 },
    price: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, default: 'BDT' },
    billingInterval: { type: String, enum: ['month', 'year'], default: 'month' },
    monthlyCredits: { type: Number, default: 0, min: 0 },
    batchLimit: { type: Number, default: 5, min: 1 },
    bgRemovalLimit: { type: Number, default: 3, min: 0 },
    validityDays: { type: Number, default: 30, min: 1 },
    creditRolloverEnabled: { type: Boolean, default: false },
    maxRolloverCredits: { type: Number, default: 0, min: 0 },
    activeDeviceLimit: { type: Number, default: 1, min: 1 },
    priorityLevel: { type: String, enum: ['standard', 'high', 'maximum'], default: 'standard' },
    badgeText: { type: String, default: '' },
    isPopular: { type: Boolean, default: false },
    ctaText: { type: String, default: 'Choose Plan' },
    ctaAction: { type: String, default: '' },
    features: { type: [String], default: [] },
    sortOrder: { type: Number, default: 0 },
    limits: {
      metadata: { type: Number, default: 0, min: 0 },
      backgroundRemoval: { type: Number, default: 0, min: 0 },
      threeDGeneration: { type: Number, default: 0, min: 0 },
      imageUploads: { type: Number, default: 0, min: 0 },
      apiRequests: { type: Number, default: 0, min: 0 },
      storageMB: { type: Number, default: 0, min: 0 },
    },
    active: { type: Boolean, default: true, index: true },
    isPublic: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export { OFFICIAL_PLANS_SEED };

export const Plan = models.Plan || model('Plan', PlanSchema);