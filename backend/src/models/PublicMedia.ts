import { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IPublicMedia extends Document {
  _id: Types.ObjectId;
  id: string;
  businessId: Types.ObjectId;
  filename: string;
  mimeType: string;
  data: Buffer;
  createdAt: Date;
  updatedAt: Date;
}

const PublicMediaSchema = new Schema<IPublicMedia>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    filename: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    mimeType: { type: String, required: true, trim: true, maxlength: 64 },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

applySchemaTransforms(PublicMediaSchema);

export const PublicMedia = getOrCreateModel<IPublicMedia>('PublicMedia', PublicMediaSchema);
