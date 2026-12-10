import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IResAvenueConfig extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  hotelCode: string;
  username: string;
  password: string;
  forwardUrl: string | null;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  sheetName: string;
  headerSynced: boolean;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ResAvenueConfigSchema = new Schema<IResAvenueConfig>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    hotelCode: { type: String, default: '260', trim: true, maxlength: 40 },
    username: { type: String, default: 'amitashg@hotmail.com', trim: true, maxlength: 140 },
    password: { type: String, default: 'divine!123', trim: true, maxlength: 140 },
    forwardUrl: {
      type: String,
      default: 'https://management.moteldivine.com/webapi/bookings-update',
      trim: true,
      maxlength: 500,
    },
    spreadsheetId: { type: String, default: null, trim: true, maxlength: 160 },
    spreadsheetTitle: { type: String, default: null, trim: true, maxlength: 200 },
    spreadsheetUrl: { type: String, default: null, trim: true, maxlength: 500 },
    sheetName: { type: String, default: 'ResAvenue Bookings', trim: true, maxlength: 80 },
    headerSynced: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true },
);

applySchemaTransforms(ResAvenueConfigSchema);

export const ResAvenueConfig = getOrCreateModel<IResAvenueConfig>(
  'ResAvenueConfig',
  ResAvenueConfigSchema,
);
