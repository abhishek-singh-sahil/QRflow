import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface ISpreadsheetConnection extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  formId: Types.ObjectId;
  googleIntegrationId: Types.ObjectId | null;
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string | null;
  sheetName: string;
  headerSynced: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SpreadsheetConnectionSchema = new Schema<ISpreadsheetConnection>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    formId: { type: Schema.Types.ObjectId, ref: 'Form', required: true, unique: true },
    googleIntegrationId: {
      type: Schema.Types.ObjectId,
      ref: 'GoogleIntegration',
      default: null,
    },
    spreadsheetId: { type: String, required: true, trim: true },
    spreadsheetTitle: { type: String, required: true, trim: true },
    spreadsheetUrl: { type: String, default: null },
    sheetName: { type: String, default: 'Submissions', trim: true },
    headerSynced: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

SpreadsheetConnectionSchema.index({ businessId: 1 });
applySchemaTransforms(SpreadsheetConnectionSchema);

export const SpreadsheetConnection = getOrCreateModel<ISpreadsheetConnection>(
  'SpreadsheetConnection',
  SpreadsheetConnectionSchema,
);
