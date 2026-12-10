import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IFoodOrderLog extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  platform: string;
  orderId: string;
  customerName: string;
  phone: string;
  itemsSummary: string;
  items: unknown[];
  totalAmount: number;
  status: string;
  rawPayload: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const FoodOrderLogSchema = new Schema<IFoodOrderLog>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    platform: { type: String, default: 'Mid-Manager', trim: true, maxlength: 64 },
    orderId: { type: String, required: true, trim: true, maxlength: 120 },
    customerName: { type: String, default: 'Guest', trim: true, maxlength: 120 },
    phone: { type: String, default: '', trim: true, maxlength: 32 },
    itemsSummary: { type: String, default: '', trim: true, maxlength: 1000 },
    items: { type: [Schema.Types.Mixed], default: [] },
    totalAmount: { type: Number, default: 0 },
    status: { type: String, default: 'NEW', trim: true, maxlength: 48 },
    rawPayload: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

FoodOrderLogSchema.index({ businessId: 1, orderId: 1 }, { unique: true });
FoodOrderLogSchema.index({ businessId: 1, createdAt: -1 });

applySchemaTransforms(FoodOrderLogSchema);

export const FoodOrderLog = getOrCreateModel<IFoodOrderLog>('FoodOrderLog', FoodOrderLogSchema);
