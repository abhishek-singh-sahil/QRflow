import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IOAuthState extends Document {
  _id: Types.ObjectId;
  nonceHash: string;
  userId: Types.ObjectId | null;
  businessId: Types.ObjectId | null;
  expiresAt: Date;
  createdAt: Date;
}

const OAuthStateSchema = new Schema<IOAuthState>(
  {
    nonceHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

OAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applySchemaTransforms(OAuthStateSchema);

export const OAuthState = getOrCreateModel<IOAuthState>('OAuthState', OAuthStateSchema);
