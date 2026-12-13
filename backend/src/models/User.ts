import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IUser extends Document {
  _id: Types.ObjectId;
  id: string;
  email: string;
  passwordHash: string | null;
  googleId: string | null;
  fullName: string;
  emailVerifiedAt: Date | null;
  isPlatformAdmin: boolean;
  modulePermissions: {
    whatsapp: boolean;
    booking: boolean;
    booking_resavenue: boolean;
    booking_manual: boolean;
    food_order: boolean;
    room_query: boolean;
  };
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 255,
    },
    passwordHash: {
      type: String,
      default: null,
    },
    googleId: {
      type: String,
      default: null,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    emailVerifiedAt: { type: Date, default: null },
    isPlatformAdmin: { type: Boolean, default: false, index: true },
    modulePermissions: {
      whatsapp: { type: Boolean, default: false },
      booking: { type: Boolean, default: false },
      booking_resavenue: { type: Boolean, default: false },
      booking_manual: { type: Boolean, default: false },
      food_order: { type: Boolean, default: false },
      room_query: { type: Boolean, default: false },
    },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

UserSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: 'string' } },
  },
);
applySchemaTransforms(UserSchema);

export interface IAuthTokenDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

const EmailVerificationTokenSchema = new Schema<IAuthTokenDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
EmailVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applySchemaTransforms(EmailVerificationTokenSchema);

const PasswordResetTokenSchema = new Schema<IAuthTokenDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applySchemaTransforms(PasswordResetTokenSchema);

export const User = getOrCreateModel<IUser>('User', UserSchema);
export const EmailVerificationToken = getOrCreateModel<IAuthTokenDoc>(
  'EmailVerificationToken',
  EmailVerificationTokenSchema,
);
export const PasswordResetToken = getOrCreateModel<IAuthTokenDoc>(
  'PasswordResetToken',
  PasswordResetTokenSchema,
);
