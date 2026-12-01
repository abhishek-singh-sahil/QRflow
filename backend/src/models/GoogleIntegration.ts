import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { GoogleIntegrationStatus } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IGoogleIntegration extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  googleAccountEmail: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  tokenExpiresAt: Date | null;
  scopes: string[];
  status: GoogleIntegrationStatus;
  lastError: string | null;
  connectedByUserId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const GoogleIntegrationSchema = new Schema<IGoogleIntegration>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    googleAccountEmail: { type: String, required: true, lowercase: true, trim: true },
    encryptedAccessToken: { type: String, required: true },
    encryptedRefreshToken: { type: String, required: true },
    tokenExpiresAt: { type: Date, default: null },
    scopes: { type: [String], default: [] },
    status: {
      type: String,
      enum: Object.values(GoogleIntegrationStatus),
      default: GoogleIntegrationStatus.CONNECTED,
      required: true,
    },
    lastError: { type: String, default: null },
    connectedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

applySchemaTransforms(GoogleIntegrationSchema);

export const GoogleIntegration = getOrCreateModel<IGoogleIntegration>(
  'GoogleIntegration',
  GoogleIntegrationSchema,
);
