import { z } from 'zod';
import { BusinessCategory, MembershipRole } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { containsUnsafeMarkup } from '../utils/sanitize.js';

const safeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !containsUnsafeMarkup(v), 'Invalid characters detected');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[0-9]/, 'Password must include a number');

export const registerSchema = z
  .object({
    fullName: safeText(2, 100),
    email: z.string().trim().email().max(255).toLowerCase(),
    password: passwordSchema,
    businessName: safeText(2, 120),
    businessCategory: z.nativeEnum(BusinessCategory).default(BusinessCategory.RESTAURANT),
    timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().max(255).toLowerCase(),
    password: z.string().min(1).max(128),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email().max(255).toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
    password: passwordSchema,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
  })
  .strict();

export const switchBusinessSchema = z
  .object({
    businessId: z.string().regex(OBJECT_ID_REGEX, 'Invalid businessId'),
  })
  .strict();

export const createBusinessSchema = z
  .object({
    name: safeText(2, 120),
    category: z.nativeEnum(BusinessCategory).default(BusinessCategory.RESTAURANT),
    timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
  })
  .strict();

export const updateBusinessSchema = z
  .object({
    name: safeText(2, 120).optional(),
    category: z.nativeEnum(BusinessCategory).optional(),
    brandColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
    retentionDays: z.number().int().min(30).max(3650).optional(),
    privacyNotice: safeText(0, 1000).nullable().optional(),
  })
  .strict();

export const addStaffSchema = z
  .object({
    fullName: safeText(2, 100),
    email: z.string().trim().email().max(255).toLowerCase(),
    password: passwordSchema,
    role: z.nativeEnum(MembershipRole).default(MembershipRole.STAFF),
  })
  .strict();
