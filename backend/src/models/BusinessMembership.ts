import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { MembershipRole } from '../types/enums.js';
import { applySchemaTransforms, getOrCreateModel } from './schemaHelpers.js';

export interface IBusinessMembership extends Document {
  _id: Types.ObjectId;
  id: string;
  userId: Types.ObjectId;
  businessId: Types.ObjectId;
  role: MembershipRole;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessMembershipSchema = new Schema<IBusinessMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    role: {
      type: String,
      enum: Object.values(MembershipRole),
      default: MembershipRole.OWNER,
      required: true,
    },
  },
  { timestamps: true },
);

BusinessMembershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });
BusinessMembershipSchema.index({ businessId: 1 });
applySchemaTransforms(BusinessMembershipSchema);

export const BusinessMembership = getOrCreateModel<IBusinessMembership>(
  'BusinessMembership',
  BusinessMembershipSchema,
);
