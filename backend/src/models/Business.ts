import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { BusinessCategory } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IBusiness extends Document {
  _id: Types.ObjectId;
  id: string;
  name: string;
  slug: string;
  category: BusinessCategory;
  logoUrl: string | null;
  brandColor: string;
  accentColor: string;
  timezone: string;
  retentionDays: number;
  privacyNotice: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessSchema = new Schema<IBusiness>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: {
      type: String,
      enum: Object.values(BusinessCategory),
      default: BusinessCategory.RESTAURANT,
      required: true,
    },
    logoUrl: { type: String, default: null },
    brandColor: {
      type: String,
      default: '#49352A',
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    accentColor: {
      type: String,
      default: '#E8DCC8',
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    timezone: { type: String, default: 'Asia/Kolkata', maxlength: 64 },
    retentionDays: { type: Number, default: 365, min: 30, max: 3650 },
    privacyNotice: { type: String, default: null, maxlength: 1000 },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

BusinessSchema.index({ archivedAt: 1 });
applySchemaTransforms(BusinessSchema);

export const Business = getOrCreateModel<IBusiness>('Business', BusinessSchema);
