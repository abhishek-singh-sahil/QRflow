import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { SyncStatus } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IWhatsAppLead extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  whatsAppConfigId: Types.ObjectId;
  messageId: string;
  customerName: string;
  whatsappId: string;
  phoneNumber: string | null;
  incomingMessage: string;
  leadSource: string;
  messageTimestamp: Date;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: Date | null;
  syncLockedUntil: Date | null;
  receivedAt: Date;
}

const WhatsAppLeadSchema = new Schema<IWhatsAppLead>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    whatsAppConfigId: { type: Schema.Types.ObjectId, ref: 'WhatsAppConfig', required: true },
    messageId: { type: String, required: true, unique: true, trim: true },
    customerName: { type: String, default: 'Unknown', trim: true, maxlength: 160 },
    whatsappId: { type: String, required: true, trim: true, maxlength: 64 },
    phoneNumber: { type: String, default: null, trim: true, maxlength: 32 },
    incomingMessage: { type: String, default: '', maxlength: 4000 },
    leadSource: { type: String, default: 'WhatsApp QR', maxlength: 80 },
    messageTimestamp: { type: Date, required: true },
    syncStatus: {
      type: String,
      enum: Object.values(SyncStatus),
      default: SyncStatus.NOT_CONFIGURED,
      required: true,
    },
    syncError: { type: String, default: null },
    lastSyncedAt: { type: Date, default: null },
    syncLockedUntil: { type: Date, default: null },
    receivedAt: { type: Date, default: () => new Date(), required: true },
  },
  { timestamps: false },
);

WhatsAppLeadSchema.index({ businessId: 1, messageTimestamp: -1 });
WhatsAppLeadSchema.index({ businessId: 1, syncStatus: 1 });
applySchemaTransforms(WhatsAppLeadSchema);

export const WhatsAppLead = getOrCreateModel<IWhatsAppLead>(
  'WhatsAppLead',
  WhatsAppLeadSchema,
);
