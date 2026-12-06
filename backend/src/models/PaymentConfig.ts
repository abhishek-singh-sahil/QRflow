import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IPaymentConfig extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  publicSlug: string;
  enabled: boolean;
  businessName: string;
  upiId: string;
  upiPayeeName: string;
  entryFeeAmount: number;
  allowCustomAmount: boolean;
  pageHeading: string;
  pageDescription: string;
  qrToken: string;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  sheetName: string;
  headerSynced: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentConfigSchema = new Schema<IPaymentConfig>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    publicSlug: { type: String, required: true, unique: true, trim: true },
    enabled: { type: Boolean, default: false },
    businessName: { type: String, required: true, trim: true, maxlength: 120 },
    upiId: { type: String, default: '', trim: true, maxlength: 120 },
    upiPayeeName: { type: String, default: '', trim: true, maxlength: 120 },
    entryFeeAmount: { type: Number, default: 150, min: 1, max: 100000 },
    allowCustomAmount: { type: Boolean, default: false },
    pageHeading: {
      type: String,
      default: 'Entry Fee Payment',
      trim: true,
      maxlength: 160,
    },
    pageDescription: {
      type: String,
      default: 'Enter your details below and complete payment using any UPI app.',
      trim: true,
      maxlength: 500,
    },
    qrToken: { type: String, required: true, trim: true },
    spreadsheetId: { type: String, default: null, trim: true },
    spreadsheetTitle: { type: String, default: null, trim: true },
    spreadsheetUrl: { type: String, default: null, trim: true },
    sheetName: { type: String, default: 'Entry Payments', trim: true },
    headerSynced: { type: Boolean, default: false },
  },
  { timestamps: true },
);

applySchemaTransforms(PaymentConfigSchema);

export const PaymentConfig = getOrCreateModel<IPaymentConfig>(
  'PaymentConfig',
  PaymentConfigSchema,
);
