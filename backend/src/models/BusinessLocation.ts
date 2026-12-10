import crypto from 'node:crypto';
import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { LocationType } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IBusinessLocation extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  name: string;
  code: string;
  locationType: LocationType;
  branchName: string | null;
  qrToken: string;
  isActive: boolean;
  activeBookingId: Types.ObjectId | null;
  assignedGuestName: string | null;
  assignedGuestPhone: string | null;
  assignedCheckInAt: Date | null;
  assignedCheckOutAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessLocationSchema = new Schema<IBusinessLocation>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    locationType: {
      type: String,
      enum: Object.values(LocationType),
      default: LocationType.TABLE,
      required: true,
    },
    branchName: { type: String, default: null, trim: true, maxlength: 80 },
    qrToken: { type: String, unique: true, sparse: true, trim: true, maxlength: 64 },
    isActive: { type: Boolean, default: true },
    activeBookingId: { type: Schema.Types.ObjectId, ref: 'ExternalApiLog', default: null },
    assignedGuestName: { type: String, default: null, trim: true, maxlength: 140 },
    assignedGuestPhone: { type: String, default: null, trim: true, maxlength: 32 },
    assignedCheckInAt: { type: Date, default: null },
    assignedCheckOutAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

BusinessLocationSchema.index({ businessId: 1, code: 1 }, { unique: true });
BusinessLocationSchema.index({ businessId: 1, locationType: 1, archivedAt: 1 });
BusinessLocationSchema.pre('validate', function (next) {
  if (!this.qrToken) {
    this.qrToken = crypto.randomBytes(12).toString('base64url');
  }
  next();
});
applySchemaTransforms(BusinessLocationSchema);

export const BusinessLocation = getOrCreateModel<IBusinessLocation>(
  'BusinessLocation',
  BusinessLocationSchema,
);
