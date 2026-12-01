import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { FormStatus } from '../types/enums.js';
import { FormFieldSchema, type IFormField } from './FormField.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IForm extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  publicId: string;
  title: string;
  description: string | null;
  category: string;
  status: FormStatus;
  logoUrl: string | null;
  brandColor: string | null;
  successMessage: string;
  privacyNotice: string | null;
  requireConsent: boolean;
  consentLabel: string | null;
  enableCaptcha: boolean;
  availableFrom: Date | null;
  availableUntil: Date | null;
  publishedVersion: number;
  fields: IFormField[];
  publishedSchema: IFormField[] | null;
  createdById: Types.ObjectId | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const FormSchema = new Schema<IForm>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    publicId: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: null, maxlength: 1000 },
    category: { type: String, default: 'GENERAL', maxlength: 64 },
    status: {
      type: String,
      enum: Object.values(FormStatus),
      default: FormStatus.DRAFT,
      required: true,
    },
    logoUrl: { type: String, default: null },
    brandColor: { type: String, default: null, match: /^#[0-9A-Fa-f]{6}$/ },
    successMessage: {
      type: String,
      default: 'Thank you for sharing your feedback with us.',
      maxlength: 500,
    },
    privacyNotice: { type: String, default: null, maxlength: 1000 },
    requireConsent: { type: Boolean, default: false },
    consentLabel: { type: String, default: null, maxlength: 300 },
    enableCaptcha: { type: Boolean, default: false },
    availableFrom: { type: Date, default: null },
    availableUntil: { type: Date, default: null },
    publishedVersion: { type: Number, default: 0, min: 0 },
    fields: { type: [FormFieldSchema], default: [] },
    publishedSchema: { type: Schema.Types.Mixed, default: null },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

FormSchema.index({ businessId: 1, status: 1, archivedAt: 1 });
FormSchema.index({ businessId: 1, updatedAt: -1 });
applySchemaTransforms(FormSchema);

export const Form = getOrCreateModel<IForm>('Form', FormSchema);
