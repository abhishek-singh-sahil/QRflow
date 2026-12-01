import { z } from 'zod';
import { FieldType, FormStatus } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { containsUnsafeMarkup } from '../utils/sanitize.js';

const safeString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !containsUnsafeMarkup(v), 'Executable HTML or script content is not allowed');

export const fieldConfigSchema = z
  .object({
    minLength: z.number().int().min(0).max(5000).optional(),
    maxLength: z.number().int().min(1).max(10000).optional(),
    min: z.number().min(-1000000).max(1000000).optional(),
    max: z.number().min(-1000000).max(1000000).optional(),
    pattern: z.string().max(200).optional(),
    options: z.array(safeString(120)).max(50).optional(),
    allowedFileTypes: z
      .array(z.enum(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']))
      .max(4)
      .optional(),
    maxFileSizeMb: z.number().min(0.5).max(5).optional(),
  })
  .strict()
  .default({});

export const formFieldInputSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX).optional(),
    key: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'Field key must start with a letter and contain only letters, numbers, and underscores'),
    type: z.nativeEnum(FieldType),
    label: safeString(160).refine((v) => v.length >= 1, 'Field label is required'),
    placeholder: safeString(200).nullable().optional(),
    helpText: safeString(300).nullable().optional(),
    defaultValue: safeString(300).nullable().optional(),
    required: z.boolean().default(false),
    order: z.number().int().min(0).max(200),
    config: fieldConfigSchema,
  })
  .strict();

export const createFormSchema = z
  .object({
    title: safeString(160).refine((v) => v.length >= 2, 'Form title must be at least 2 characters'),
    description: safeString(1000).nullable().optional(),
    category: safeString(64).default('GENERAL'),
    template: z
      .enum(['BLANK', 'RESTAURANT_FEEDBACK', 'HOTEL_GUEST', 'HOUSEKEEPING', 'CAFE_REVIEW'])
      .default('BLANK'),
    successMessage: safeString(500).optional(),
    privacyNotice: safeString(1000).nullable().optional(),
    requireConsent: z.boolean().default(false),
    consentLabel: safeString(300).nullable().optional(),
    enableCaptcha: z.boolean().default(false),
    fields: z.array(formFieldInputSchema).max(100).optional(),
  })
  .strict();

export const updateFormSchema = z
  .object({
    title: safeString(160).refine((v) => v.length >= 2, 'Form title must be at least 2 characters').optional(),
    description: safeString(1000).nullable().optional(),
    category: safeString(64).optional(),
    brandColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .nullable()
      .optional(),
    successMessage: safeString(500).optional(),
    privacyNotice: safeString(1000).nullable().optional(),
    requireConsent: z.boolean().optional(),
    consentLabel: safeString(300).nullable().optional(),
    enableCaptcha: z.boolean().optional(),
    availableFrom: z.string().datetime().nullable().optional(),
    availableUntil: z.string().datetime().nullable().optional(),
    fields: z.array(formFieldInputSchema).max(100).optional(),
  })
  .strict();

export const listFormsQuerySchema = z
  .object({
    status: z.nativeEnum(FormStatus).optional(),
    search: safeString(100).optional(),
  })
  .strict();

export const idParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_REGEX, 'Invalid identifier'),
});
