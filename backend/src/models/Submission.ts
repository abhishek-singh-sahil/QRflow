import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { SyncStatus } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface ISubmissionAttachment {
  fieldKey: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface ISubmission extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  formId: Types.ObjectId;
  qrCodeId: Types.ObjectId | null;
  locationId: Types.ObjectId | null;
  locationLabel: string | null;
  idempotencyKey: string | null;
  answers: Record<string, unknown>;
  attachments: ISubmissionAttachment[] | null;
  consentGiven: boolean;
  submittedIpHash: string | null;
  userAgent: string | null;
  syncStatus: SyncStatus;
  archivedAt: Date | null;
  submittedAt: Date;
}

const SubmissionSchema = new Schema<ISubmission>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    formId: { type: Schema.Types.ObjectId, ref: 'Form', required: true },
    qrCodeId: { type: Schema.Types.ObjectId, ref: 'QRCode', default: null },
    locationId: { type: Schema.Types.ObjectId, ref: 'BusinessLocation', default: null },
    locationLabel: { type: String, default: null, trim: true, maxlength: 80 },
    idempotencyKey: { type: String, default: null, maxlength: 128 },
    answers: { type: Schema.Types.Mixed, required: true, default: {} },
    attachments: { type: Schema.Types.Mixed, default: null },
    consentGiven: { type: Boolean, default: false },
    submittedIpHash: { type: String, default: null },
    userAgent: { type: String, default: null, maxlength: 255 },
    syncStatus: {
      type: String,
      enum: Object.values(SyncStatus),
      default: SyncStatus.NOT_CONFIGURED,
      required: true,
    },
    archivedAt: { type: Date, default: null },
    submittedAt: { type: Date, default: () => new Date(), required: true },
  },
  { timestamps: false },
);

SubmissionSchema.index(
  { formId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);
SubmissionSchema.index({ businessId: 1, archivedAt: 1, submittedAt: -1 });
SubmissionSchema.index({ formId: 1, archivedAt: 1, submittedAt: -1 });
SubmissionSchema.index({ businessId: 1, syncStatus: 1 });
SubmissionSchema.index({ businessId: 1, locationLabel: 1 });
applySchemaTransforms(SubmissionSchema);

export const Submission = getOrCreateModel<ISubmission>('Submission', SubmissionSchema);
