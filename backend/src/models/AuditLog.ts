import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId | null;
  userId: Types.ObjectId | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, maxlength: 120 },
    resourceType: { type: String, required: true, maxlength: 80 },
    resourceId: { type: String, default: null, maxlength: 120 },
    metadata: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

AuditLogSchema.index({ businessId: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });
applySchemaTransforms(AuditLogSchema);

export const AuditLog = getOrCreateModel<IAuditLog>('AuditLog', AuditLogSchema);
