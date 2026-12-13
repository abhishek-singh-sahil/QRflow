import { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
  'DEFAULT',
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export interface IDailyOffer extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  dayOfWeek: DayOfWeek;
  offerTitle: string;
  discountText: string;
  couponPrefix: string;
  termsAndConditions: string;
  validHours: string;
  printDelayMinutes: number;
  landingPageUrl: string;
  paymentQrDataUrl: string | null;
  hotelLogoDataUrl: string | null;
  importantContacts: string;
  menuHighlights: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DailyOfferSchema = new Schema<IDailyOffer>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    dayOfWeek: {
      type: String,
      enum: DAYS_OF_WEEK,
      required: true,
    },
    offerTitle: { type: String, required: true, trim: true, maxlength: 160 },
    discountText: { type: String, required: true, trim: true, maxlength: 240 },
    couponPrefix: { type: String, default: 'DIVINE', trim: true, uppercase: true, maxlength: 24 },
    termsAndConditions: {
      type: String,
      default: 'Valid on dine-in / stay during active hours. One coupon per check-in.',
      trim: true,
      maxlength: 1000,
    },
    validHours: { type: String, default: '24 Hours', trim: true, maxlength: 120 },
    printDelayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
    landingPageUrl: {
      type: String,
      default: 'https://qrformflow.vercel.app',
      trim: true,
      maxlength: 500,
    },
    paymentQrDataUrl: { type: String, default: null, maxlength: 450000 },
    hotelLogoDataUrl: { type: String, default: null, maxlength: 250000 },
    importantContacts: { type: String, default: '', trim: true, maxlength: 1000 },
    menuHighlights: { type: String, default: '', trim: true, maxlength: 2500 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

DailyOfferSchema.index({ businessId: 1, dayOfWeek: 1 }, { unique: true });
applySchemaTransforms(DailyOfferSchema);

export const DailyOffer = getOrCreateModel<IDailyOffer>('DailyOffer', DailyOfferSchema);
