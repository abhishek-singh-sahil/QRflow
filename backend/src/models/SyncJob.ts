import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { SyncJobStatus } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface ISyncJob extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  submissionId: Types.ObjectId;
  spreadsheetConnectionId: Types.ObjectId;
  status: SyncJobStatus;
  retryCount: number;
  maxRetries: number;
  nextRunAt: Date;
  lastAttemptAt: Date | null;
  syncedAt: Date | null;
  errorCategory: string | null;
  lastErrorMessage: string | null;
  idempotencyToken: string;
  createdAt: Date;
  updatedAt: Date;
}

const SyncJobSchema = new Schema<ISyncJob>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true, unique: true },
    spreadsheetConnectionId: {
      type: Schema.Types.ObjectId,
      ref: 'SpreadsheetConnection',
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(SyncJobStatus),
      default: SyncJobStatus.PENDING,
      required: true,
    },
    retryCount: { type: Number, default: 0, min: 0 },
    maxRetries: { type: Number, default: 5, min: 1 },
    nextRunAt: { type: Date, default: () => new Date(), required: true },
    lastAttemptAt: { type: Date, default: null },
    syncedAt: { type: Date, default: null },
    errorCategory: { type: String, default: null },
    lastErrorMessage: { type: String, default: null },
    idempotencyToken: { type: String, required: true },
  },
  { timestamps: true },
);

SyncJobSchema.index({ status: 1, nextRunAt: 1 });
SyncJobSchema.index({ businessId: 1, status: 1 });
applySchemaTransforms(SyncJobSchema);

export const SyncJob = getOrCreateModel<ISyncJob>('SyncJob', SyncJobSchema);
