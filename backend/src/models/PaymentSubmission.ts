import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { PaymentStatus, SyncStatus } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IPaymentSubmission extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  paymentConfigId: Types.ObjectId;
  referenceId: string;
  idempotencyKey: string | null;
  customerName: string;
  mobileNumber: string;
  entryAmount: number;
  paymentStatus: PaymentStatus;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: Date | null;
  syncLockedUntil: Date | null;
  submittedIpHash: string | null;
  verifiedAt: Date | null;
  verifiedByUserId: Types.ObjectId | null;
  submittedAt: Date;
}

const PaymentSubmissionSchema = new Schema<IPaymentSubmission>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    paymentConfigId: { type: Schema.Types.ObjectId, ref: 'PaymentConfig', required: true },
    referenceId: { type: String, required: true, unique: true, trim: true },
    idempotencyKey: { type: String, default: null, maxlength: 128 },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    mobileNumber: { type: String, required: true, trim: true, maxlength: 24 },
    entryAmount: { type: Number, required: true, min: 1 },
    paymentStatus: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.PENDING_MANUAL_VERIFICATION,
      required: true,
    },
    syncStatus: {
      type: String,
      enum: Object.values(SyncStatus),
      default: SyncStatus.NOT_CONFIGURED,
      required: true,
    },
    syncError: { type: String, default: null },
    lastSyncedAt: { type: Date, default: null },
    syncLockedUntil: { type: Date, default: null },
    submittedIpHash: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
    verifiedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    submittedAt: { type: Date, default: () => new Date(), required: true },
  },
  { timestamps: false },
);

PaymentSubmissionSchema.index(
  { paymentConfigId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);
PaymentSubmissionSchema.index({ businessId: 1, submittedAt: -1 });
PaymentSubmissionSchema.index({ businessId: 1, paymentStatus: 1 });
PaymentSubmissionSchema.index({ businessId: 1, syncStatus: 1 });
applySchemaTransforms(PaymentSubmissionSchema);

export const PaymentSubmission = getOrCreateModel<IPaymentSubmission>(
  'PaymentSubmission',
  PaymentSubmissionSchema,
);
