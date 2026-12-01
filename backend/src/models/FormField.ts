import mongoose, { Schema, type Types } from 'mongoose';
import { FieldType } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IFormField {
  _id?: Types.ObjectId;
  id?: string;
  formId?: Types.ObjectId;
  key: string;
  type: FieldType;
  label: string;
  placeholder: string | null;
  helpText: string | null;
  defaultValue: string | null;
  required: boolean;
  order: number;
  config: Record<string, unknown>;
}

export const FormFieldSchema = new Schema<IFormField>(
  {
    formId: { type: Schema.Types.ObjectId, ref: 'Form' },
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
      match: /^[a-zA-Z][a-zA-Z0-9_]*$/,
    },
    type: {
      type: String,
      enum: Object.values(FieldType),
      required: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 160 },
    placeholder: { type: String, default: null, maxlength: 200 },
    helpText: { type: String, default: null, maxlength: 300 },
    defaultValue: { type: String, default: null, maxlength: 300 },
    required: { type: Boolean, default: false },
    order: { type: Number, required: true, min: 0 },
    config: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

applySchemaTransforms(FormFieldSchema);

export const FormField = getOrCreateModel<IFormField>('FormField', FormFieldSchema);
