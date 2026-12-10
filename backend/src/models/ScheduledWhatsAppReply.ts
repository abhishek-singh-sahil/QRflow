import { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export type ScheduledReplyStatus = 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED';

export interface IScheduledWhatsAppReply extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  whatsAppConfigId: Types.ObjectId;
  stepIndex: number;
  toPhone: string;
  customerName: string;
  messageText: string;
  buttonText: string | null;
  buttonUrl: string | null;
  sendAt: Date;
  status: ScheduledReplyStatus;
  deliveryStatus: string | null;
  externalJobId: string | null;
  sentAt: Date | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ScheduledWhatsAppReplySchema = new Schema<IScheduledWhatsAppReply>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    whatsAppConfigId: { type: Schema.Types.ObjectId, ref: 'WhatsAppConfig', required: true },
    stepIndex: { type: Number, default: 0 },
    toPhone: { type: String, required: true, trim: true, maxlength: 32 },
    customerName: { type: String, default: 'Guest', trim: true, maxlength: 120 },
    messageText: { type: String, required: true, trim: true, maxlength: 1000 },
    buttonText: { type: String, default: null, trim: true, maxlength: 20 },
    buttonUrl: { type: String, default: null, trim: true, maxlength: 500 },
    sendAt: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['PENDING', 'SENT', 'FAILED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    deliveryStatus: { type: String, default: null, trim: true, maxlength: 32 },
    externalJobId: { type: String, default: null, trim: true, maxlength: 80 },
    sentAt: { type: Date, default: null },
    error: { type: String, default: null, maxlength: 400 },
  },
  { timestamps: true },
);

ScheduledWhatsAppReplySchema.index({ status: 1, sendAt: 1 });
applySchemaTransforms(ScheduledWhatsAppReplySchema);

export const ScheduledWhatsAppReply = getOrCreateModel<IScheduledWhatsAppReply>(
  'ScheduledWhatsAppReply',
  ScheduledWhatsAppReplySchema,
);
