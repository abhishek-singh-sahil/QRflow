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
  autoReplyEnabled: boolean;
  autoReplyMessage: string;
  autoReplyImageUrl: string | null;
  autoReplyButtonText: string;
  autoReplySequence: Array<{
    delayValue: number;
    delayUnit: 'MINUTES' | 'HOURS';
    message: string;
    includeOfferLink: boolean;
  }>;
  autoReplyCustomUrl: string | null;
  lastAutoReplyStatus: string | null;
  lastAutoReplyError: string | null;
  lastAutoReplyAt: Date | null;
  qrToken: string;
  provider: 'META' | 'DOTPE';
  dotpeWabaNumber: string | null;
  encryptedDotpeApiKey: string | null;
  dotpeApiKeyHint: string | null;
  dotpeUseTemplate: boolean;
  dotpeTemplateName: string | null;
  dotpeTemplateLanguage: string | null;
  dotpeTemplateHeaderParam: string | null;
  dotpeTemplateBodyParams: string[];
  webhookVerifyToken: string | null;
  phoneNumberId: string | null;
  wabaId: string | null;
  encryptedAppSecret: string | null;
  appSecretHint: string | null;
  encryptedAccessToken: string | null;
  accessTokenHint: string | null;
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
    autoReplyEnabled: { type: Boolean, default: true },
    autoReplyMessage: {
      type: String,
      default:
        'Welcome to Motel Divine International, {name}! Date: {date}. Your coupon code is {coupon}.',
      trim: true,
      maxlength: 1000,
    },
    autoReplyImageUrl: { type: String, default: null, trim: true, maxlength: 500 },
    autoReplyButtonText: {
      type: String,
      default: 'View Offer',
      trim: true,
      maxlength: 20,
    },
    autoReplySequence: {
      type: [
        {
          delayValue: { type: Number, required: true, min: 1, max: 1440 },
          delayUnit: { type: String, enum: ['MINUTES', 'HOURS'], default: 'MINUTES' },
          message: { type: String, required: true, trim: true, maxlength: 1000 },
          includeOfferLink: { type: Boolean, default: true },
        },
      ],
      default: [],
    },
    autoReplyCustomUrl: { type: String, default: null, trim: true, maxlength: 500 },
    lastAutoReplyStatus: { type: String, default: null },
    lastAutoReplyError: { type: String, default: null },
    lastAutoReplyAt: { type: Date, default: null },
    qrToken: { type: String, required: true, trim: true },
    provider: { type: String, enum: ['META', 'DOTPE'], default: 'META' },
    dotpeWabaNumber: { type: String, default: null, trim: true, maxlength: 24 },
    encryptedDotpeApiKey: { type: String, default: null },
    dotpeApiKeyHint: { type: String, default: null, trim: true },
    dotpeUseTemplate: { type: Boolean, default: false },
    dotpeTemplateName: { type: String, default: null, trim: true, maxlength: 160 },
    dotpeTemplateLanguage: { type: String, default: null, trim: true, maxlength: 32 },
    dotpeTemplateHeaderParam: { type: String, default: null, trim: true, maxlength: 1000 },
    dotpeTemplateBodyParams: { type: [String], default: [] },
    webhookVerifyToken: { type: String, default: null, trim: true, maxlength: 128 },
    phoneNumberId: { type: String, default: null, trim: true },
    wabaId: { type: String, default: null, trim: true },
    encryptedAppSecret: { type: String, default: null },
    appSecretHint: { type: String, default: null, trim: true },
    encryptedAccessToken: { type: String, default: null },
    accessTokenHint: { type: String, default: null, trim: true },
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

// Never serialize encrypted credential blobs in JSON outputs
const baseToJson = WhatsAppConfigSchema.get('toJSON');
WhatsAppConfigSchema.set('toJSON', {
  ...baseToJson,
  transform(doc: any, ret: any, options: any) {
    if (typeof baseToJson?.transform === 'function') {
      baseToJson.transform(doc, ret, options);
    }
    delete ret.encryptedAppSecret;
    delete ret.encryptedAccessToken;
    return ret;
  },
});

export const WhatsAppConfig = getOrCreateModel<IWhatsAppConfig>(
  'WhatsAppConfig',
  WhatsAppConfigSchema,
);
