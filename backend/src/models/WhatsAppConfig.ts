import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IWhatsAppConfig extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  publicSlug: string;
  enabled: boolean;
  businessName: string;
  whatsappNumber: string;
  defaultMessage: string;
  qrToken: string;
  phoneNumberId: string | null;
  wabaId: string | null;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  sheetName: string;
  headerSynced: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppConfigSchema = new Schema<IWhatsAppConfig>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    publicSlug: { type: String, required: true, unique: true, trim: true },
    enabled: { type: Boolean, default: false },
    businessName: { type: String, required: true, trim: true, maxlength: 120 },
    whatsappNumber: { type: String, default: '', trim: true, maxlength: 24 },
    defaultMessage: {
      type: String,
      default: 'Hello, I visited your business and would like to connect with you.',
      trim: true,
      maxlength: 1000,
    },
    qrToken: { type: String, required: true, trim: true },
    phoneNumberId: { type: String, default: null, trim: true },
    wabaId: { type: String, default: null, trim: true },
    spreadsheetId: { type: String, default: null, trim: true },
    spreadsheetTitle: { type: String, default: null, trim: true },
    spreadsheetUrl: { type: String, default: null, trim: true },
    sheetName: { type: String, default: 'WhatsApp Leads', trim: true },
    headerSynced: { type: Boolean, default: false },
  },
  { timestamps: true },
);

WhatsAppConfigSchema.index(
  { phoneNumberId: 1 },
  {
    partialFilterExpression: { phoneNumberId: { $type: 'string' } },
  },
);
applySchemaTransforms(WhatsAppConfigSchema);

export const WhatsAppConfig = getOrCreateModel<IWhatsAppConfig>(
  'WhatsAppConfig',
  WhatsAppConfigSchema,
);
