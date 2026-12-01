import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IOAuthState extends Document {
  _id: Types.ObjectId;
  nonceHash: string;
  userId: Types.ObjectId;
  businessId: Types.ObjectId;
  expiresAt: Date;
  createdAt: Date;
}

const OAuthStateSchema = new Schema<IOAuthState>(
  {
    nonceHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

OAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applySchemaTransforms(OAuthStateSchema);

export const OAuthState = getOrCreateModel<IOAuthState>('OAuthState', OAuthStateSchema);
