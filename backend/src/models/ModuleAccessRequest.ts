import { Schema, type Document, type Types } from 'mongoose';
import { AccessRequestStatus, AppModule } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IModuleAccessRequest extends Document {
  _id: Types.ObjectId;
  id: string;
  userId: Types.ObjectId;
  businessId: Types.ObjectId;
  module: AppModule;
  status: AccessRequestStatus;
  note: string | null;
  adminNote: string | null;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ModuleAccessRequestSchema = new Schema<IModuleAccessRequest>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    module: {
      type: String,
      enum: Object.values(AppModule),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(AccessRequestStatus),
      default: AccessRequestStatus.PENDING,
      required: true,
      index: true,
    },
    note: { type: String, default: null, trim: true, maxlength: 500 },
    adminNote: { type: String, default: null, trim: true, maxlength: 500 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

ModuleAccessRequestSchema.index({ userId: 1, module: 1, createdAt: -1 });
ModuleAccessRequestSchema.index({ status: 1, createdAt: -1 });
applySchemaTransforms(ModuleAccessRequestSchema);

export const ModuleAccessRequest = getOrCreateModel<IModuleAccessRequest>(
  'ModuleAccessRequest',
  ModuleAccessRequestSchema,
);
