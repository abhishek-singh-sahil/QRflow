import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface ISession extends Document {
  _id: Types.ObjectId;
  id: string;
  userId: Types.ObjectId;
  activeBusinessId: Types.ObjectId | null;
  refreshTokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date;
  createdAt: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    activeBusinessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    refreshTokenHash: { type: String, required: true, unique: true },
    userAgent: { type: String, default: null, maxlength: 255 },
    ipAddress: { type: String, default: null, maxlength: 64 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

SessionSchema.index({ userId: 1, revokedAt: 1 });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applySchemaTransforms(SessionSchema);

export const Session = getOrCreateModel<ISession>('Session', SessionSchema);
