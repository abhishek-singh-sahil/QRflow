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
  paymentMode: 'UPI_INTENT' | 'PINELABS_PAY_BY_LINK';
  pineLabsEnvironment: 'UAT' | 'PRODUCTION';
  pineLabsMerchantId: string | null;
  pineLabsClientId: string | null;
  encryptedPineLabsSecret: string | null;
  pineLabsSecretHint: string | null;
  pineLabsApiBaseUrl: string | null;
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
    paymentMode: {
      type: String,
      enum: ['UPI_INTENT', 'PINELABS_PAY_BY_LINK'],
      default: 'UPI_INTENT',
    },
    pineLabsEnvironment: {
      type: String,
      enum: ['UAT', 'PRODUCTION'],
      default: 'UAT',
    },
    pineLabsMerchantId: { type: String, default: null, trim: true, maxlength: 120 },
    pineLabsClientId: { type: String, default: null, trim: true, maxlength: 200 },
    encryptedPineLabsSecret: { type: String, default: null },
    pineLabsSecretHint: { type: String, default: null, trim: true },
    pineLabsApiBaseUrl: { type: String, default: null, trim: true, maxlength: 300 },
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

const baseToJson = PaymentConfigSchema.get('toJSON');
PaymentConfigSchema.set('toJSON', {
  ...baseToJson,
  transform(doc: any, ret: any, options: any) {
    if (typeof baseToJson?.transform === 'function') {
      baseToJson.transform(doc, ret, options);
    }
    delete ret.encryptedPineLabsSecret;
    return ret;
  },
});

export const PaymentConfig = getOrCreateModel<IPaymentConfig>(
  'PaymentConfig',
  PaymentConfigSchema,
);
