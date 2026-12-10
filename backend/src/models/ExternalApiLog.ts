import { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IExternalApiLog extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  provider: string;
  guestName: string;
  phone: string;
  bookingRef: string;
  amount: number;
  status: string;
  bookingDate: string | null;
  checkIn: string | null;
  checkOut: string | null;
  roomType: string | null;
  assignedRoomId: Types.ObjectId | null;
  assignedRoomName: string | null;
  rawPayload: Record<string, unknown>;
  whatsappSent: boolean;
  whatsappSentAt: Date | null;
  whatsappError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ExternalApiLogSchema = new Schema<IExternalApiLog>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    provider: { type: String, default: 'eSavenue', trim: true, maxlength: 80 },
    guestName: { type: String, required: true, trim: true, maxlength: 140 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    bookingRef: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, default: 0, min: 0 },
    status: { type: String, default: 'CONFIRMED', trim: true, maxlength: 64 },
    bookingDate: { type: String, default: null, trim: true, maxlength: 64 },
    checkIn: { type: String, default: null, trim: true, maxlength: 40 },
    checkOut: { type: String, default: null, trim: true, maxlength: 40 },
    roomType: { type: String, default: null, trim: true, maxlength: 120 },
    assignedRoomId: { type: Schema.Types.ObjectId, ref: 'BusinessLocation', default: null },
    assignedRoomName: { type: String, default: null, trim: true, maxlength: 80 },
    rawPayload: { type: Schema.Types.Mixed, default: {} },
    whatsappSent: { type: Boolean, default: false },
    whatsappSentAt: { type: Date, default: null },
    whatsappError: { type: String, default: null, maxlength: 400 },
  },
  { timestamps: true },
);

ExternalApiLogSchema.index({ businessId: 1, createdAt: -1 });
ExternalApiLogSchema.index({ businessId: 1, bookingRef: 1 });
applySchemaTransforms(ExternalApiLogSchema);

export const ExternalApiLog = getOrCreateModel<IExternalApiLog>(
  'ExternalApiLog',
  ExternalApiLogSchema,
);
