import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IQRCode extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  formId: Types.ObjectId;
  locationId: Types.ObjectId | null;
  token: string;
  label: string;
  locationLabel: string | null;
  isActive: boolean;
  scanCount: number;
  submissionCount: number;
  lastScannedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const QRCodeSchema = new Schema<IQRCode>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    formId: { type: Schema.Types.ObjectId, ref: 'Form', required: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'BusinessLocation', default: null },
    token: { type: String, required: true, unique: true, trim: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    locationLabel: { type: String, default: null, trim: true, maxlength: 80 },
    isActive: { type: Boolean, default: true },
    scanCount: { type: Number, default: 0, min: 0 },
    submissionCount: { type: Number, default: 0, min: 0 },
    lastScannedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

QRCodeSchema.index({ businessId: 1, formId: 1, createdAt: 1 });
QRCodeSchema.index({ businessId: 1, isActive: 1 });
applySchemaTransforms(QRCodeSchema);

export const QRCode = getOrCreateModel<IQRCode>('QRCode', QRCodeSchema);
