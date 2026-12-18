import { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface ICustomerMessage {
  text: string;
  timestamp: Date;
}

export interface ICustomerLog extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  name: string;
  phone: string;
  source: string;
  checkInTime: Date;
  lastMessageAt: Date;
  hasUnreadMessage: boolean;
  messages: ICustomerMessage[];
  bookingId: Types.ObjectId | null;
  bookedRoomName: string | null;
  bookingCheckedOut: boolean;
  assignedOfferId: Types.ObjectId | null;
  offerTitle: string;
  discountText: string;
  couponCode: string;
  termsAndConditions: string;
  landingPageUrl: string;
  paymentQrDataUrl: string | null;
  voiceAnnounced: boolean;
  printed: boolean;
  printDispatchedAt: Date | null;
  printScheduledAt: Date;
  acknowledgedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerLogSchema = new Schema<ICustomerLog>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    source: { type: String, default: 'WhatsApp QR', trim: true, maxlength: 64 },
    checkInTime: { type: Date, default: () => new Date(), index: true },
    lastMessageAt: { type: Date, default: () => new Date(), index: true },
    hasUnreadMessage: { type: Boolean, default: true },
    messages: {
      type: [
        {
          text: { type: String, trim: true, maxlength: 1000, required: true },
          timestamp: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
    },
    bookingId: { type: Schema.Types.ObjectId, ref: 'ExternalApiLog', default: null },
    bookedRoomName: { type: String, default: null, trim: true, maxlength: 80 },
    bookingCheckedOut: { type: Boolean, default: false },
    assignedOfferId: { type: Schema.Types.ObjectId, ref: 'DailyOffer', default: null },
    offerTitle: { type: String, default: 'Welcome Offer', trim: true, maxlength: 160 },
    discountText: { type: String, default: 'Complimentary Welcome Treat', trim: true, maxlength: 240 },
    couponCode: { type: String, required: true, trim: true, maxlength: 64 },
    termsAndConditions: { type: String, default: '', trim: true, maxlength: 1000 },
    landingPageUrl: { type: String, default: 'https://qrformflow.vercel.app', trim: true, maxlength: 500 },
    paymentQrDataUrl: { type: String, default: null, maxlength: 450000 },
    voiceAnnounced: { type: Boolean, default: false },
    printed: { type: Boolean, default: false, index: true },
    printDispatchedAt: { type: Date, default: null },
    printScheduledAt: { type: Date, required: true, index: true },
    acknowledgedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

CustomerLogSchema.index({ businessId: 1, checkInTime: -1 });
CustomerLogSchema.index({ businessId: 1, lastMessageAt: -1 });
CustomerLogSchema.index({ printed: 1, printScheduledAt: 1 });
applySchemaTransforms(CustomerLogSchema);

export const CustomerLog = getOrCreateModel<ICustomerLog>('CustomerLog', CustomerLogSchema);
