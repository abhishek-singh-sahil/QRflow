import mongoose, { Schema, Types, type Model } from 'mongoose';
import { Errors } from '../utils/errors.js';

export function getOrCreateModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (
    (mongoose.models[name] as Model<T> | undefined) ??
    mongoose.model<T>(name, schema)
  );
}

export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function parseObjectId(id: string, label = 'identifier'): Types.ObjectId {
  if (!OBJECT_ID_REGEX.test(id) || !mongoose.isValidObjectId(id)) {
    throw Errors.badRequest(`Invalid ${label}`);
  }
  return new Types.ObjectId(id);
}

export function applySchemaTransforms<T>(schema: Schema<T>) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret: Record<string, unknown>) {
      if (ret._id) {
        ret.id = String(ret._id);
        delete ret._id;
      }
      delete ret.__v;
      return ret;
    },
  });

  schema.set('toObject', {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret: Record<string, unknown>) {
      if (ret._id) {
        ret.id = String(ret._id);
        delete ret._id;
      }
      delete ret.__v;
      return ret;
    },
  });
}
