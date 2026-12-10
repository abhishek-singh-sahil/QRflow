import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export type RoomQueryCategory =
  | 'Room Service'
  | 'Housekeeping'
  | 'Maintenance'
  | 'Reception'
  | 'General';

export type RoomQueryStatus = 'NEW' | 'IN_PROGRESS' | 'COMPLETED';

export interface IRoomQueryLog extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  locationId: Types.ObjectId | null;
  roomNumber: string;
  category: RoomQueryCategory;
  message: string;
  guestName: string | null;
  guestPhone: string | null;
  voiceAnnounced: boolean;
  status: RoomQueryStatus;
  createdAt: Date;
  updatedAt: Date;
}

const RoomQueryLogSchema = new Schema<IRoomQueryLog>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'BusinessLocation', default: null },
    roomNumber: { type: String, required: true, trim: true, maxlength: 80 },
    category: {
      type: String,
      enum: ['Room Service', 'Housekeeping', 'Maintenance', 'Reception', 'General'],
      default: 'General',
    },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    guestName: { type: String, default: null, trim: true, maxlength: 120 },
    guestPhone: { type: String, default: null, trim: true, maxlength: 32 },
    voiceAnnounced: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['NEW', 'IN_PROGRESS', 'COMPLETED'],
      default: 'NEW',
    },
  },
  { timestamps: true },
);

RoomQueryLogSchema.index({ businessId: 1, createdAt: -1 });
RoomQueryLogSchema.index({ businessId: 1, status: 1, createdAt: -1 });

applySchemaTransforms(RoomQueryLogSchema);

export const RoomQueryLog = getOrCreateModel<IRoomQueryLog>('RoomQueryLog', RoomQueryLogSchema);
